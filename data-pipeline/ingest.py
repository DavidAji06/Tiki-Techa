import os

import requests
import psycopg2
from psycopg2.extras import execute_values
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

from dotenv import load_dotenv

# the repo-root .env; real environment variables take precedence, as for the backend and docker compose
ROOT_ENV_FILE = Path(__file__).resolve().parent.parent / ".env"

FPL_BASE_URL = "https://fantasy.premierleague.com/api"

# keep in sync with MatchService.MIN_PRICE in the backend
MIN_PRICE = Decimal("3.5")

# how many recent gameweeks of per-player stats are kept, for form
FORM_GAMEWEEKS = 5

# without a timeout, one hung request would stop the daily refresh for good
TIMEOUT_SECONDS = 30

def fetch_bootstrap_data():
    response = requests.get(f"{FPL_BASE_URL}/bootstrap-static/", timeout=TIMEOUT_SECONDS)
    response.raise_for_status()
    return response.json()

def upsert_teams(cursor, teams):
    for team in teams:
        team_id = team["id"]  # PK — fail loudly and immediately if missing, nothing works without it
        name = team.get("name", "Unknown")
        short_name = team.get("short_name", "")

        cursor.execute(
            """
            INSERT INTO teams (id, name, short_name)
            VALUES (%s, %s, %s)
            ON CONFLICT (id) DO UPDATE SET
                name = EXCLUDED.name,
                short_name = EXCLUDED.short_name
            """,
            (team_id, name, short_name)
        )

def apply_fpl_price_change(current_price, old_fpl_cost, new_fpl_cost):
    """Move a player's in-game price by however much their real FPL price changed.

    now_cost is the in-game market price: it starts at FPL's price and is then moved by simulated
    matches. Overwriting it with FPL's price on every refresh would erase those in-game movements,
    so only the real-world *change* since the last refresh is applied.

    Returns (new in-game price, applied delta).
    """
    if old_fpl_cost is None:
        # first refresh since fpl_cost was introduced: no baseline yet, so just record one
        return current_price, Decimal("0")

    new_price = current_price + (new_fpl_cost - old_fpl_cost)
    if new_price < current_price:
        # same floor as the backend: never pushed below MIN_PRICE (a price already below it can't fall further)
        new_price = max(new_price, min(current_price, MIN_PRICE))
    return new_price, new_price - current_price


def fetch_current_prices(cursor):
    # lock every player row so a match simulated mid-refresh can't interleave with these price updates
    cursor.execute("SELECT id, now_cost, fpl_cost FROM players FOR UPDATE")
    return {player_id: (now_cost, fpl_cost) for player_id, now_cost, fpl_cost in cursor.fetchall()}


def upsert_players(cursor, players):
    current_prices = fetch_current_prices(cursor)
    refreshed_at = datetime.now()
    price_changes = 0

    for player in players:
        player_id = player["id"]        # PK — fail loudly
        team_id = player["team"]        # FK — also fail loudly, since a player with no team is meaningless data

        first_name = player.get("first_name", "")
        second_name = player.get("second_name", "")
        name = f"{first_name} {second_name}".strip()

        position_id = player.get("element_type")
        total_points = player.get("total_points", 0)
        fpl_cost = Decimal(player.get("now_cost", 0)) / Decimal(10) # must convert from integer to decimal since FPL API returns cost in tenths of a million

        if player_id in current_prices:
            current_price, old_fpl_cost = current_prices[player_id]
            now_cost, delta = apply_fpl_price_change(current_price, old_fpl_cost, fpl_cost)
        else:
            now_cost, delta = fpl_cost, Decimal("0")  # new player: the in-game price starts at FPL's
        selected_by_percent = float(player.get("selected_by_percent", 0))
        minutes = player.get("minutes", 0)
        goals_scored = player.get("goals_scored", 0)
        assists = player.get("assists", 0)
        clean_sheets = player.get("clean_sheets", 0)
        goals_conceded = player.get("goals_conceded", 0)
        own_goals = player.get("own_goals", 0)
        penalties_saved = player.get("penalties_saved", 0)
        penalties_missed = player.get("penalties_missed", 0)
        yellow_cards = player.get("yellow_cards", 0)
        red_cards = player.get("red_cards", 0)

        cursor.execute(
            """
            INSERT INTO players (
                id, name, team_id, position_id, total_points, now_cost, fpl_cost,
                selected_by_percent, minutes, goals_scored, assists,
                clean_sheets, goals_conceded, own_goals, penalties_saved,
                penalties_missed, yellow_cards, red_cards
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (id) DO UPDATE SET
                name = EXCLUDED.name,
                team_id = EXCLUDED.team_id,
                position_id = EXCLUDED.position_id,
                total_points = EXCLUDED.total_points,
                now_cost = EXCLUDED.now_cost,
                fpl_cost = EXCLUDED.fpl_cost,
                selected_by_percent = EXCLUDED.selected_by_percent,
                minutes = EXCLUDED.minutes,
                goals_scored = EXCLUDED.goals_scored,
                assists = EXCLUDED.assists,
                clean_sheets = EXCLUDED.clean_sheets,
                goals_conceded = EXCLUDED.goals_conceded,
                own_goals = EXCLUDED.own_goals,
                penalties_saved = EXCLUDED.penalties_saved,
                penalties_missed = EXCLUDED.penalties_missed,
                yellow_cards = EXCLUDED.yellow_cards,
                red_cards = EXCLUDED.red_cards
            """,
            (
                player_id, name, team_id, position_id, total_points, now_cost, fpl_cost,
                selected_by_percent, minutes, goals_scored, assists,
                clean_sheets, goals_conceded, own_goals, penalties_saved,
                penalties_missed, yellow_cards, red_cards
            )
        )

        if delta != 0:
            # logged with no match: a real-world FPL price change, not an in-game one
            cursor.execute(
                "INSERT INTO price_changes (player_id, match_id, delta, changed_at) VALUES (%s, NULL, %s, %s)",
                (player_id, delta, refreshed_at)
            )
            price_changes += 1

    print(f"  applied {price_changes} real-world price changes")

def upsert_fixtures(cursor, fixtures):
    for fixture in fixtures:
        fixture_id = fixture["id"]           # PK — fail loudly
        home_team_id = fixture["team_h"]     # FK — fail loudly
        away_team_id = fixture["team_a"]     # FK — fail loudly
        kickoff_time = fixture.get("kickoff_time")
        gameweek = fixture.get("event")      # genuinely nullable in the API — defaulting 

        cursor.execute(
            """
            INSERT INTO fixtures (id, home_team_id, away_team_id, kickoff_time, gameweek, finished)
            VALUES (%s, %s, %s, %s, %s, %s)
            ON CONFLICT (id) DO UPDATE SET
                home_team_id = EXCLUDED.home_team_id,
                away_team_id = EXCLUDED.away_team_id,
                kickoff_time = EXCLUDED.kickoff_time,
                gameweek = EXCLUDED.gameweek,
                finished = EXCLUDED.finished
            """,
            # "finished" comes after the bonus points, so the points are final by then
            (fixture_id, home_team_id, away_team_id, kickoff_time, gameweek, bool(fixture.get("finished")))
        )

def gameweeks_started(fixtures, at):
    """The gameweeks that had kicked off by the given time, in order."""
    return sorted({
        fixture["event"] for fixture in fixtures
        if fixture.get("event") is not None and fixture.get("kickoff_time")
        and datetime.fromisoformat(fixture["kickoff_time"]) < at
    })

def gameweeks_still_needed(cursor, started):
    """Older gameweeks with league matches waiting for their points, e.g. after this script hasn't run for weeks."""
    cursor.execute("SELECT DISTINCT gameweek FROM league_fixtures WHERE type = 'GAMEWEEK' AND match_id IS NULL")
    waiting = {gameweek for (gameweek,) in cursor.fetchall()}
    return sorted(waiting & set(started[:-FORM_GAMEWEEKS]))

def fetch_recent_gameweeks(gameweeks):
    """Rows for player_gameweeks: every player's stats in each of the given gameweeks."""
    rows = []
    for gameweek in gameweeks:
        response = requests.get(f"{FPL_BASE_URL}/event/{gameweek}/live/", timeout=TIMEOUT_SECONDS)
        response.raise_for_status()
        for element in response.json()["elements"]:
            stats = element["stats"]
            rows.append((element["id"], gameweek, stats["total_points"], stats["minutes"],
                         stats["goals_scored"], stats["assists"]))
    return rows

def replace_recent_gameweeks(cursor, rows):
    # replaced as a whole, so old gameweeks (and last season's) never linger
    cursor.execute("DELETE FROM player_gameweeks")
    if rows:
        execute_values(
            cursor,
            "INSERT INTO player_gameweeks (player_id, gameweek, points, minutes, goals, assists) VALUES %s",
            rows
        )

def save_refresh(cursor, refreshed_at, gameweeks_played):
    # one row (see DataRefresh in the backend): the gameweeks the players' season totals cover
    cursor.execute(
        """
        INSERT INTO data_refresh (id, refreshed_at, gameweeks_played)
        VALUES (1, %s, %s)
        ON CONFLICT (id) DO UPDATE SET
            refreshed_at = EXCLUDED.refreshed_at,
            gameweeks_played = EXCLUDED.gameweeks_played
        """,
        (refreshed_at, gameweeks_played)
    )

def require(key):
    value = os.environ.get(key)
    if not value:
        raise RuntimeError(f"{key} is not set; copy .env.example to .env at the repo root and fill it in")
    return value


def main():
    load_dotenv(ROOT_ENV_FILE)
    print("Fetching bootstrap data (teams + players)...")
    bootstrap = fetch_bootstrap_data()
    fetched_at = datetime.now(timezone.utc)
    teams = bootstrap["teams"]
    players = bootstrap["elements"]  # FPL calls players "elements"

    print("Fetching fixtures...")
    fixtures_response = requests.get(f"{FPL_BASE_URL}/fixtures/", timeout=TIMEOUT_SECONDS)
    fixtures_response.raise_for_status()
    fixtures = fixtures_response.json()

    started = gameweeks_started(fixtures, fetched_at)
    recent = started[-FORM_GAMEWEEKS:]
    print(f"Fetching player stats for gameweeks {recent}...")
    recent_rows = fetch_recent_gameweeks(recent)

    conn = psycopg2.connect(
        host=os.environ.get("DB_HOST", "localhost"),
        port=5432,
        dbname="tikitecha",
        user="postgres",
        password=require("POSTGRES_PASSWORD")
    )

    try:
        with conn.cursor() as cursor:
            print(f"Upserting {len(teams)} teams...")
            upsert_teams(cursor, teams)

            print(f"Upserting {len(players)} players...")
            upsert_players(cursor, players)

            print(f"Upserting {len(fixtures)} fixtures...")
            upsert_fixtures(cursor, fixtures)

            older = gameweeks_still_needed(cursor, started)
            replace_recent_gameweeks(cursor, recent_rows + fetch_recent_gameweeks(older))

            save_refresh(cursor, fetched_at, len(started))
            print(f"Player stats cover {len(started)} gameweeks")

        conn.commit()
        print("Done — all data committed.")
    except Exception as e:
        conn.rollback()
        print(f"Something went wrong, rolled back: {e}")
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()
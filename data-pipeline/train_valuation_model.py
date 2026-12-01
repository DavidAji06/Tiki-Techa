import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error
import joblib

from features import FEATURES, RAW_STATS, per_gameweek_features

# fraction of gameweeks (by round, in time order) used for training; the rest is the test set
TRAIN_FRACTION = 0.8


def build_training_data(df):
    df = df.sort_values(["player_id", "round"]).copy()
    grouped = df.groupby("player_id")

    # season-to-date totals as of the end of each gameweek — the same thing the
    # players table holds at serving time
    totals = grouped[RAW_STATS].cumsum()
    gameweeks = grouped.cumcount() + 1

    features = pd.DataFrame(
        [per_gameweek_features(row, gw) for row, gw in zip(totals.to_dict("records"), gameweeks)],
        index=df.index,
    )
    df = pd.concat([df, features], axis=1)

    # target: the points scored in the *next* gameweek
    df["next_points"] = grouped["total_points"].shift(-1)
    return df.dropna(subset=["next_points"])


def main():
    df = build_training_data(pd.read_csv("player_gameweek_history.csv"))

    # split by time rather than at random: rows from the same player's season are
    # strongly correlated, so a random split leaks the future into training
    rounds = sorted(df["round"].unique())
    cutoff = rounds[int(len(rounds) * TRAIN_FRACTION) - 1]
    train, test = df[df["round"] <= cutoff], df[df["round"] > cutoff]

    model = LinearRegression()
    model.fit(train[FEATURES], train["next_points"])

    mae = mean_absolute_error(test["next_points"], model.predict(test[FEATURES]))
    baseline_mae = mean_absolute_error(test["next_points"], [train["next_points"].mean()] * len(test))

    print(f"Trained on rounds <= {cutoff} ({len(train)} rows), tested on later rounds ({len(test)} rows)")
    print(f"Model MAE:    {mae:.3f} points")
    print(f"Baseline MAE: {baseline_mae:.3f} points")

    joblib.dump(model, "valuation_model.joblib")
    print("Model saved to valuation_model.joblib")


if __name__ == "__main__":
    main()

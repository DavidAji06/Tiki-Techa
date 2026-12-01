"""
Feature engineering shared by training (train_valuation_model.py) and serving
(valuation_service.py). Both sides MUST build features through this module so
the model never sees inputs on a different scale from the ones it was trained on.

The model's features are a player's season-to-date *per-gameweek averages*.
At training time these come from cumulative sums over the per-gameweek history;
at serving time they come from the season totals stored in the database divided
by the number of gameweeks played so far. Both describe the same quantity.
"""

RAW_STATS = ["minutes", "total_points", "goals_scored", "assists", "clean_sheets"]
FEATURES = [f"{stat}_per_gw" for stat in RAW_STATS]


def per_gameweek_features(totals: dict, gameweeks: int) -> dict:
    """Turn season-to-date totals into per-gameweek averages."""
    if gameweeks <= 0:
        raise ValueError("gameweeks must be positive")
    return {f"{stat}_per_gw": totals[stat] / gameweeks for stat in RAW_STATS}

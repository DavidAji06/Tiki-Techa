from fastapi import FastAPI
from pydantic import BaseModel, Field
import joblib
import pandas as pd

from features import FEATURES, per_gameweek_features


class PlayerSeasonStats(BaseModel):
    """Season-to-date totals, exactly as stored in the players table."""
    player_id: int
    minutes: int
    total_points: int
    goals_scored: int
    assists: int
    clean_sheets: int


class PredictionRequest(BaseModel):
    gameweeks_played: int = Field(gt=0)
    players: list[PlayerSeasonStats]


app = FastAPI()
model = joblib.load("valuation_model.joblib")


@app.post("/predict")
def predict(request: PredictionRequest):
    if not request.players:
        return {"predictions": []}

    rows = [per_gameweek_features(p.model_dump(), request.gameweeks_played) for p in request.players]
    predicted = model.predict(pd.DataFrame(rows)[FEATURES])

    return {
        "predictions": [
            {"playerId": p.player_id, "predictedNextPoints": round(float(points), 2)}
            for p, points in zip(request.players, predicted)
        ]
    }

from __future__ import annotations

from recspreadsim.models import clamp


DEFAULT_REC_WEIGHTS = {
    "random": 0.12,
    "popularity": 0.28,
    "social": 0.20,
    "personalized": 0.40,
}

PLATFORM_PRIORS = {
    "short_video": {
        "random": 0.10,
        "popularity": 0.34,
        "social": 0.16,
        "personalized": 0.40,
    },
    "social_media": {
        "random": 0.12,
        "popularity": 0.24,
        "social": 0.34,
        "personalized": 0.30,
    },
    "news": {
        "random": 0.08,
        "popularity": 0.30,
        "social": 0.12,
        "personalized": 0.50,
    },
}

OBSERVATION_KEYS = {
    "exploration_rate": "random",
    "popularity_bias": "popularity",
    "hot_score_bias": "popularity",
    "social_amplification": "social",
    "personalization_strength": "personalized",
}


def normalize_weights(weights: dict[str, float]) -> dict[str, float]:
    normalized = {key: clamp(float(value), 0.0, 1.0) for key, value in weights.items()}
    total = sum(normalized.values())
    if total <= 0.0:
        return DEFAULT_REC_WEIGHTS.copy()
    return {key: value / total for key, value in normalized.items()}


class PlatformCalibrator:
    """Estimate surrogate recommendation weights from coarse platform observations."""

    def estimate_rec_weights(
        self,
        platform: str,
        observations: dict[str, float],
        baseline: dict[str, float] | None = None,
    ) -> dict[str, float]:
        weights = self._platform_prior(platform)
        if baseline:
            weights.update(normalize_weights(baseline))

        for observation_key, weight_key in OBSERVATION_KEYS.items():
            if observation_key not in observations:
                continue
            observed_value = clamp(float(observations[observation_key]))
            weights[weight_key] = (weights.get(weight_key, 0.0) + observed_value) / 2.0

        return normalize_weights(weights)

    @staticmethod
    def _platform_prior(platform: str) -> dict[str, float]:
        normalized = platform.lower().replace("-", "_").replace(" ", "_")
        for name, weights in PLATFORM_PRIORS.items():
            if name in normalized:
                return weights.copy()
        return DEFAULT_REC_WEIGHTS.copy()

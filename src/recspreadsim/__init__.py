"""Recommendation-mediated propagation simulation framework."""

from recspreadsim.models import ContentItem, SimulationConfig, SimulationGoal
from recspreadsim.platform import SimulationRunner
from recspreadsim.user_pool import SocioVerseUserPool
from recspreadsim.validation import (
    aggregate_validation_summaries,
    load_validation_summaries,
    validate_prediction,
)

__all__ = [
    "ContentItem",
    "SocioVerseUserPool",
    "SimulationConfig",
    "SimulationGoal",
    "SimulationRunner",
    "aggregate_validation_summaries",
    "load_validation_summaries",
    "validate_prediction",
]

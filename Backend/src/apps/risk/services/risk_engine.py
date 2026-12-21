import math

from src.apps.risk.entities import (
    CheckpointRisk,
    Hazard,
    HazardAssessment,
    RiskLevel,
    combine_risk_levels,
)
from src.apps.risk.policy import (
    ASSESSMENT_RISK_POLICY,
    HazardThresholds,
    RiskPolicy,
    WindLoadRule,
    categorize_cargo_weight,
)
from src.apps.weather.entities import ArrivalWeather

HAZARD_LABELS = {
    Hazard.WIND: 'Sustained wind',
    Hazard.RAIN: 'Rain',
    Hazard.SNOW: 'Snowfall',
}
LOW_RISK_REASON = 'Wind, rain and snowfall are all in the Low range.'


class RiskEngine:
    def __init__(self, policy: RiskPolicy = ASSESSMENT_RISK_POLICY) -> None:
        self._policy = policy

    def assess(self, weather: ArrivalWeather, cargo_weight_lb: float) -> CheckpointRisk:
        require_valid_number(cargo_weight_lb)
        hazards = (
            self._assess_wind(weather.wind_speed_mph, cargo_weight_lb),
            self._assess_hazard(Hazard.RAIN, weather.rain_in_per_hour),
            self._assess_hazard(Hazard.SNOW, weather.snowfall_in_per_hour),
        )
        overall_risk = combine_risk_levels(item.risk_level for item in hazards)
        known = [item for item in hazards if item.risk_level is not RiskLevel.UNKNOWN]
        triggered = [item for item in known if item.risk_level is not RiskLevel.LOW]
        reasons = tuple(item.reason for item in hazards if item.risk_level is not RiskLevel.LOW)
        return CheckpointRisk(
            overall_risk=overall_risk,
            cargo_weight_category=categorize_cargo_weight(cargo_weight_lb),
            hazards=hazards,
            primary_hazards=tuple(
                item.hazard for item in triggered if item.risk_level is overall_risk
            ),
            triggered_hazards=tuple(item.hazard for item in triggered),
            reasons=reasons or (LOW_RISK_REASON,),
            weather_completeness_percent=round(100 * len(known) / len(hazards), 1),
        )

    def get_overall_risk(self, weather: ArrivalWeather, cargo_weight_lb: float) -> RiskLevel:
        require_valid_number(cargo_weight_lb)
        wind_risk = self._classify(Hazard.WIND, weather.wind_speed_mph)
        load_rule = self._find_load_rule(wind_risk, cargo_weight_lb)
        return combine_risk_levels(
            (
                load_rule.raised_risk if load_rule else wind_risk,
                self._classify(Hazard.RAIN, weather.rain_in_per_hour),
                self._classify(Hazard.SNOW, weather.snowfall_in_per_hour),
            )
        )

    def _assess_wind(
        self, wind_speed_mph: float | None, cargo_weight_lb: float
    ) -> HazardAssessment:
        assessment = self._assess_hazard(Hazard.WIND, wind_speed_mph)
        load_rule = self._find_load_rule(assessment.risk_level, cargo_weight_lb)
        return raise_wind_risk(assessment, load_rule) if load_rule else assessment

    def _assess_hazard(self, hazard: Hazard, measurement: float | None) -> HazardAssessment:
        thresholds = self._policy.thresholds[hazard]
        risk_level = self._classify(hazard, measurement)
        return HazardAssessment(
            hazard=hazard,
            risk_level=risk_level,
            measurement=measurement,
            unit=thresholds.unit,
            is_raised_by_cargo_weight=False,
            reason=explain_hazard(hazard, measurement, risk_level, thresholds),
        )

    def _classify(self, hazard: Hazard, measurement: float | None) -> RiskLevel:
        if measurement is None:
            return RiskLevel.UNKNOWN
        require_valid_number(measurement)
        return self._policy.thresholds[hazard].classify(measurement)

    def _find_load_rule(self, wind_risk: RiskLevel, cargo_weight_lb: float) -> WindLoadRule | None:
        return next(
            (
                rule
                for rule in self._policy.wind_load_rules
                if wind_risk is rule.wind_risk and cargo_weight_lb > rule.cargo_weight_over_lb
            ),
            None,
        )


def raise_wind_risk(assessment: HazardAssessment, rule: WindLoadRule) -> HazardAssessment:
    return HazardAssessment(
        hazard=assessment.hazard,
        risk_level=rule.raised_risk,
        measurement=assessment.measurement,
        unit=assessment.unit,
        is_raised_by_cargo_weight=True,
        reason=(
            f'{assessment.reason[:-1]}; cargo over {rule.cargo_weight_over_lb:,.0f} lb '
            f'raises it to {rule.raised_risk.label}.'
        ),
    )


def explain_hazard(
    hazard: Hazard,
    measurement: float | None,
    risk_level: RiskLevel,
    thresholds: HazardThresholds,
) -> str:
    if measurement is None:
        return f'{HAZARD_LABELS[hazard]} data is unavailable, so its risk is unknown.'
    return (
        f'{HAZARD_LABELS[hazard]} of {measurement:g} {thresholds.unit} '
        f'is in the {risk_level.label} range.'
    )


def require_valid_number(value: float) -> None:
    if not math.isfinite(value) or value < 0:
        raise ValueError('Risk inputs must be finite and not negative')

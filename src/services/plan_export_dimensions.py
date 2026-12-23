from __future__ import annotations

import math
from typing import Literal

from pydantic import BaseModel, Field

from models.plan import PlanDrawing, PlanLine, PlanObject, SavePlanDrawing

OPENING_KINDS: frozenset[str] = frozenset(
    {
        "door-opening",
        "door-sliding",
        "window-opening",
        "window-sliding",
    },
)

# Maximum centreline-to-wall distance when associating an opening without editor scale.
_DEFAULT_SNAP_RADIUS_MM = 500.0
_MIN_GAP_MM = 1.0
_ANGLE_TOL_DEG = 5.0


class WallCorner(BaseModel):
    x: float
    y: float


class OuterEnvelopeMm(BaseModel):
    min_x: float
    min_y: float
    max_x: float
    max_y: float

    @property
    def width_mm(self) -> float:
        return self.max_x - self.min_x

    @property
    def depth_mm(self) -> float:
        return self.max_y - self.min_y


class WallOpeningAssociation(BaseModel):
    object_id: str
    wall_id: str
    center_along_mm: float = Field(ge=0)
    span_start_mm: float = Field(ge=0)
    span_end_mm: float = Field(ge=0)
    snapped: bool


class DimensionSegment(BaseModel):
    kind: Literal["outer", "gap"]
    length_mm: float = Field(gt=0)
    label: str
    wall_id: str | None = None
    orientation: Literal["width", "depth"] | None = None


def wall_corners(line: PlanLine) -> list[WallCorner]:
    """Return the four corners of a wall rectangle (centerline ± half thickness)."""
    dx = line.x2 - line.x1
    dy = line.y2 - line.y1
    length = math.hypot(dx, dy)
    half = line.thickness_mm / 2
    if length < 0.001:
        return [
            WallCorner(x=line.x1 - half, y=line.y1 - half),
            WallCorner(x=line.x1 + half, y=line.y1 - half),
            WallCorner(x=line.x1 + half, y=line.y1 + half),
            WallCorner(x=line.x1 - half, y=line.y1 + half),
        ]
    px = (-dy / length) * half
    py = (dx / length) * half
    return [
        WallCorner(x=line.x1 + px, y=line.y1 + py),
        WallCorner(x=line.x2 + px, y=line.y2 + py),
        WallCorner(x=line.x2 - px, y=line.y2 - py),
        WallCorner(x=line.x1 - px, y=line.y1 - py),
    ]


def format_dimension_label(length_mm: float) -> str:
    """Format a dimension value for PDF labels (metres when at least 1000 mm)."""
    if length_mm >= 1000:
        return f"{length_mm / 1000:.2f} m"
    return f"{length_mm:.0f} mm"


def outer_envelope_mm(lines: list[PlanLine]) -> OuterEnvelopeMm:
    """Axis-aligned bounds of perimeter wall outer faces."""
    if not lines:
        msg = "plan has no walls"
        raise ValueError(msg)
    centroid = _plan_centroid(lines)
    min_x = math.inf
    min_y = math.inf
    max_x = -math.inf
    max_y = -math.inf
    for line in lines:
        start, end = _outer_face_segment(line=line, centroid=centroid)
        for point in (start, end):
            min_x = min(min_x, point.x)
            min_y = min(min_y, point.y)
            max_x = max(max_x, point.x)
            max_y = max(max_y, point.y)
    return OuterEnvelopeMm(min_x=min_x, min_y=min_y, max_x=max_x, max_y=max_y)


def associate_openings_to_walls(
    lines: list[PlanLine],
    objects: list[PlanObject],
    *,
    snap_radius_mm: float = _DEFAULT_SNAP_RADIUS_MM,
) -> list[WallOpeningAssociation]:
    """Snap catalog openings to host walls by centreline projection."""
    associations: list[WallOpeningAssociation] = []
    for obj in objects:
        if obj.kind not in OPENING_KINDS:
            continue
        match = _snap_opening_to_wall(
            obj=obj,
            lines=lines,
            snap_radius_mm=snap_radius_mm,
        )
        if match is None:
            continue
        line, center_along_mm, wall_length_mm = match
        half_width = obj.width_mm / 2
        span_start = max(0.0, center_along_mm - half_width)
        span_end = min(wall_length_mm, center_along_mm + half_width)
        associations.append(
            WallOpeningAssociation(
                object_id=obj.id,
                wall_id=line.id,
                center_along_mm=center_along_mm,
                span_start_mm=span_start,
                span_end_mm=span_end,
                snapped=True,
            ),
        )
    return associations


def collect_dimension_segments(
    drawing: PlanDrawing | SavePlanDrawing,
) -> list[DimensionSegment]:
    """Collect outer building dimensions and clear-wall gaps along host walls."""
    lines = drawing.lines
    envelope = outer_envelope_mm(lines)
    segments: list[DimensionSegment] = [
        DimensionSegment(
            kind="outer",
            length_mm=envelope.width_mm,
            label=format_dimension_label(envelope.width_mm),
            orientation="width",
        ),
        DimensionSegment(
            kind="outer",
            length_mm=envelope.depth_mm,
            label=format_dimension_label(envelope.depth_mm),
            orientation="depth",
        ),
    ]
    openings = associate_openings_to_walls(lines=lines, objects=drawing.objects)
    by_wall: dict[str, list[WallOpeningAssociation]] = {}
    for assoc in openings:
        by_wall.setdefault(assoc.wall_id, []).append(assoc)

    line_by_id = {line.id: line for line in lines}
    for wall_id, wall_openings in by_wall.items():
        line = line_by_id.get(wall_id)
        if line is None:
            continue
        wall_length_mm = _wall_length_mm(line)
        if wall_length_mm < _MIN_GAP_MM:
            continue
        spans = sorted(wall_openings, key=lambda item: item.span_start_mm)
        cursor = 0.0
        for opening in spans:
            if opening.span_start_mm - cursor >= _MIN_GAP_MM:
                gap_len = opening.span_start_mm - cursor
                segments.append(
                    DimensionSegment(
                        kind="gap",
                        length_mm=gap_len,
                        label=format_dimension_label(gap_len),
                        wall_id=wall_id,
                    ),
                )
            cursor = max(cursor, opening.span_end_mm)
        if wall_length_mm - cursor >= _MIN_GAP_MM:
            gap_len = wall_length_mm - cursor
            segments.append(
                DimensionSegment(
                    kind="gap",
                    length_mm=gap_len,
                    label=format_dimension_label(gap_len),
                    wall_id=wall_id,
                ),
            )
    return segments


def _plan_centroid(lines: list[PlanLine]) -> tuple[float, float]:
    sum_x = 0.0
    sum_y = 0.0
    for line in lines:
        sum_x += (line.x1 + line.x2) / 2
        sum_y += (line.y1 + line.y2) / 2
    count = len(lines)
    return sum_x / count, sum_y / count


def _outer_face_segment(
    *,
    line: PlanLine,
    centroid: tuple[float, float],
) -> tuple[WallCorner, WallCorner]:
    corners = wall_corners(line)
    edge01_mid = WallCorner(
        x=(corners[0].x + corners[1].x) / 2,
        y=(corners[0].y + corners[1].y) / 2,
    )
    edge23_mid = WallCorner(
        x=(corners[2].x + corners[3].x) / 2,
        y=(corners[2].y + corners[3].y) / 2,
    )
    if _distance_to_point(edge01_mid, centroid) >= _distance_to_point(edge23_mid, centroid):
        return corners[0], corners[1]
    return corners[2], corners[3]


def _distance_to_point(point: WallCorner, origin: tuple[float, float]) -> float:
    return math.hypot(point.x - origin[0], point.y - origin[1])


def _wall_length_mm(line: PlanLine) -> float:
    return math.hypot(line.x2 - line.x1, line.y2 - line.y1)


def _wall_angle_deg(line: PlanLine) -> float:
    return math.degrees(math.atan2(line.y2 - line.y1, line.x2 - line.x1))


def _angles_compatible(wall_deg: float, opening_deg: float) -> bool:
    wall = wall_deg % 180
    opening = opening_deg % 180
    diff = abs(wall - opening)
    return diff <= _ANGLE_TOL_DEG or abs(diff - 180) <= _ANGLE_TOL_DEG


def _distance_point_to_segment(
    px: float,
    py: float,
    x1: float,
    y1: float,
    x2: float,
    y2: float,
) -> float:
    dx = x2 - x1
    dy = y2 - y1
    len_sq = dx * dx + dy * dy
    if len_sq == 0:
        return math.hypot(px - x1, py - y1)
    t = ((px - x1) * dx + (py - y1) * dy) / len_sq
    t = max(0.0, min(1.0, t))
    proj_x = x1 + t * dx
    proj_y = y1 + t * dy
    return math.hypot(px - proj_x, py - proj_y)


def _closest_point_on_segment(
    px: float,
    py: float,
    x1: float,
    y1: float,
    x2: float,
    y2: float,
) -> tuple[float, float, float]:
    dx = x2 - x1
    dy = y2 - y1
    len_sq = dx * dx + dy * dy
    if len_sq == 0:
        return x1, y1, 0.0
    t = ((px - x1) * dx + (py - y1) * dy) / len_sq
    t = max(0.0, min(1.0, t))
    return x1 + t * dx, y1 + t * dy, math.sqrt(len_sq) * t


def _snap_opening_to_wall(
    *,
    obj: PlanObject,
    lines: list[PlanLine],
    snap_radius_mm: float,
) -> tuple[PlanLine, float, float] | None:
    best_distance = math.inf
    best: tuple[PlanLine, float, float] | None = None
    for line in lines:
        distance = _distance_point_to_segment(
            obj.x,
            obj.y,
            line.x1,
            line.y1,
            line.x2,
            line.y2,
        )
        max_distance = min(
            snap_radius_mm,
            line.thickness_mm / 2 + obj.depth_mm / 2 + 50.0,
        )
        if distance > max_distance:
            continue
        if distance > best_distance:
            continue
        if math.isclose(distance, best_distance, abs_tol=1e-6) and best is not None:
            if not _angles_compatible(_wall_angle_deg(line), obj.rotation_deg):
                if _angles_compatible(_wall_angle_deg(best[0]), obj.rotation_deg):
                    continue
        _, _, along_mm = _closest_point_on_segment(
            obj.x,
            obj.y,
            line.x1,
            line.y1,
            line.x2,
            line.y2,
        )
        wall_length = _wall_length_mm(line)
        best_distance = distance
        best = (line, along_mm, wall_length)
    return best
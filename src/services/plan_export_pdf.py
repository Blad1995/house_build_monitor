from __future__ import annotations

import math
from collections.abc import Callable
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

from models.plan import PlanDrawing
from services.plan_export_dimensions import (
    DimensionSegment,
    WallCorner,
    associate_openings_to_walls,
    collect_dimension_segments,
    outer_envelope_mm,
    wall_corners,
)

PAGE_SIZE = landscape((210 * mm, 297 * mm))
MARGIN_PT = 36.0
DIM_CHAIN_OFFSET_MM = 400.0
GAP_DIM_OFFSET_MM = 280.0
WALL_FILL = colors.HexColor("#3d3d3d")
VOID_FILL = colors.white
_MIN_GAP_MM = 1.0
_SCALE_BAR_MM = 1000.0


def render_plan_pdf(drawing: PlanDrawing) -> bytes:
    """Render a simplified floor-plan PDF (walls, opening voids, dimension labels)."""
    envelope = outer_envelope_mm(drawing.lines)
    segments = collect_dimension_segments(drawing)
    associations = associate_openings_to_walls(
        lines=drawing.lines,
        objects=drawing.objects,
    )
    centroid = _plan_centroid(drawing.lines)
    line_by_id = {line.id: line for line in drawing.lines}

    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=PAGE_SIZE)
    page_w, page_h = PAGE_SIZE
    plan_w = envelope.max_x - envelope.min_x
    plan_h = envelope.max_y - envelope.min_y
    inner_w = page_w - 2 * MARGIN_PT
    inner_h = page_h - 2 * MARGIN_PT
    scale = min(inner_w / plan_w, inner_h / plan_h) if plan_w > 0 and plan_h > 0 else 1.0

    def to_page(x_mm: float, y_mm: float) -> tuple[float, float]:
        x_pt = MARGIN_PT + (x_mm - envelope.min_x) * scale
        y_pt = MARGIN_PT + (envelope.max_y - y_mm) * scale
        return x_pt, y_pt

    for line in drawing.lines:
        _draw_polygon(
            pdf=pdf,
            corners=wall_corners(line),
            to_page=to_page,
            fill_color=WALL_FILL,
            stroke_color=WALL_FILL,
        )

    for assoc in associations:
        line = line_by_id.get(assoc.wall_id)
        if line is None:
            continue
        _draw_opening_void(
            pdf=pdf,
            line=line,
            span_start_mm=assoc.span_start_mm,
            span_end_mm=assoc.span_end_mm,
            to_page=to_page,
        )

    _draw_outer_dimensions(
        pdf=pdf,
        envelope=envelope,
        segments=segments,
        to_page=to_page,
        scale=scale,
    )
    _draw_gap_dimensions(
        pdf=pdf,
        drawing=drawing,
        segments=segments,
        line_by_id=line_by_id,
        centroid=centroid,
        to_page=to_page,
        scale=scale,
    )
    _draw_scale_bar(pdf=pdf, scale=scale)

    pdf.save()
    return buffer.getvalue()


def _draw_polygon(
    *,
    pdf: canvas.Canvas,
    corners: list[WallCorner],
    to_page: Callable[[float, float], tuple[float, float]],
    fill_color: colors.Color,
    stroke_color: colors.Color,
) -> None:
    if len(corners) < 3:
        return
    path = pdf.beginPath()
    x0, y0 = to_page(corners[0].x, corners[0].y)
    path.moveTo(x0, y0)
    for corner in corners[1:]:
        x_pt, y_pt = to_page(corner.x, corner.y)
        path.lineTo(x_pt, y_pt)
    path.close()
    pdf.setFillColor(fill_color)
    pdf.setStrokeColor(stroke_color)
    pdf.drawPath(path, fill=1, stroke=1)


def _draw_opening_void(
    *,
    pdf: canvas.Canvas,
    line,
    span_start_mm: float,
    span_end_mm: float,
    to_page: Callable[[float, float], tuple[float, float]],
) -> None:
    dx = line.x2 - line.x1
    dy = line.y2 - line.y1
    length = math.hypot(dx, dy)
    if length < _MIN_GAP_MM:
        return
    ux = dx / length
    uy = dy / length
    half = line.thickness_mm / 2
    px = -uy * half
    py = ux * half
    sx = line.x1 + ux * span_start_mm
    sy = line.y1 + uy * span_start_mm
    ex = line.x1 + ux * span_end_mm
    ey = line.y1 + uy * span_end_mm
    corners = [
        WallCorner(x=sx + px, y=sy + py),
        WallCorner(x=ex + px, y=ey + py),
        WallCorner(x=ex - px, y=ey - py),
        WallCorner(x=sx - px, y=sy - py),
    ]
    _draw_polygon(
        pdf=pdf,
        corners=corners,
        to_page=to_page,
        fill_color=VOID_FILL,
        stroke_color=VOID_FILL,
    )


def _draw_outer_dimensions(
    *,
    pdf: canvas.Canvas,
    envelope,
    segments: list[DimensionSegment],
    to_page: Callable[[float, float], tuple[float, float]],
    scale: float,
) -> None:
    outer = [segment for segment in segments if segment.kind == "outer"]
    for segment in outer:
        if segment.orientation == "width":
            y_mm = envelope.max_y + DIM_CHAIN_OFFSET_MM
            p1 = to_page(envelope.min_x, y_mm)
            p2 = to_page(envelope.max_x, y_mm)
            _draw_linear_dimension(
                pdf=pdf,
                p1=p1,
                p2=p2,
                label=segment.label,
                scale=scale,
                tick_inward=True,
            )
        elif segment.orientation == "depth":
            x_mm = envelope.min_x - DIM_CHAIN_OFFSET_MM
            p1 = to_page(x_mm, envelope.min_y)
            p2 = to_page(x_mm, envelope.max_y)
            _draw_linear_dimension(
                pdf=pdf,
                p1=p1,
                p2=p2,
                label=segment.label,
                scale=scale,
                tick_inward=True,
            )


def _draw_gap_dimensions(
    *,
    pdf: canvas.Canvas,
    drawing: PlanDrawing,
    segments: list[DimensionSegment],
    line_by_id: dict,
    centroid: tuple[float, float],
    to_page: Callable[[float, float], tuple[float, float]],
    scale: float,
) -> None:
    gap_segments = [segment for segment in segments if segment.kind == "gap"]
    gap_positions = list(_iter_gap_positions(drawing=drawing, line_by_id=line_by_id))
    if len(gap_segments) != len(gap_positions):
        msg = "gap segment count does not match computed gap positions"
        raise ValueError(msg)
    for segment, position in zip(gap_segments, gap_positions, strict=True):
        line = position["line"]
        start_mm = position["start_mm"]
        end_mm = position["end_mm"]
        mid_mm = (start_mm + end_mm) / 2
        p_start = _point_on_wall(line=line, along_mm=start_mm)
        p_end = _point_on_wall(line=line, along_mm=end_mm)
        p_mid = _point_on_wall(line=line, along_mm=mid_mm)
        outward = _outward_normal(
            line=line,
            reference_point=p_mid,
            centroid=centroid,
        )
        offset = GAP_DIM_OFFSET_MM
        q_start = (
            p_start[0] + outward[0] * offset,
            p_start[1] + outward[1] * offset,
        )
        q_end = (
            p_end[0] + outward[0] * offset,
            p_end[1] + outward[1] * offset,
        )
        _draw_linear_dimension(
            pdf=pdf,
            p1=to_page(q_start[0], q_start[1]),
            p2=to_page(q_end[0], q_end[1]),
            label=segment.label,
            scale=scale,
            tick_inward=False,
        )


def _draw_linear_dimension(
    *,
    pdf: canvas.Canvas,
    p1: tuple[float, float],
    p2: tuple[float, float],
    label: str,
    scale: float,
    tick_inward: bool,
) -> None:
    pdf.setStrokeColor(colors.HexColor("#222222"))
    pdf.setLineWidth(0.5)
    pdf.line(p1[0], p1[1], p2[0], p2[1])
    tick_len = max(4.0, 3.0 * scale)
    dx = p2[0] - p1[0]
    dy = p2[1] - p1[1]
    length = math.hypot(dx, dy)
    if length < 0.01:
        return
    perp_x = -dy / length
    perp_y = dx / length
    direction = -1.0 if tick_inward else 1.0
    for point in (p1, p2):
        pdf.line(
            point[0],
            point[1],
            point[0] + perp_x * tick_len * direction,
            point[1] + perp_y * tick_len * direction,
        )
    font_size = max(7.0, min(9.0, 8.0 * math.sqrt(scale / 0.05)))
    pdf.setFont("Helvetica", font_size)
    pdf.setFillColor(colors.HexColor("#111111"))
    mid_x = (p1[0] + p2[0]) / 2
    mid_y = (p1[1] + p2[1]) / 2
    angle = math.degrees(math.atan2(dy, dx))
    pdf.saveState()
    pdf.translate(mid_x, mid_y)
    if abs(angle) > 90:
        angle += 180
    pdf.rotate(angle)
    pdf.drawCentredString(0, 2.0, label)
    pdf.restoreState()


def _draw_scale_bar(*, pdf: canvas.Canvas, scale: float) -> None:
    bar_len_pt = _SCALE_BAR_MM * scale
    x0 = MARGIN_PT
    y0 = MARGIN_PT
    pdf.setStrokeColor(colors.HexColor("#222222"))
    pdf.setLineWidth(1.0)
    pdf.line(x0, y0, x0 + bar_len_pt, y0)
    tick = 4.0
    for x_tick in (x0, x0 + bar_len_pt):
        pdf.line(x_tick, y0 - tick, x_tick, y0 + tick)
    pdf.setFont("Helvetica", 8)
    pdf.setFillColor(colors.HexColor("#111111"))
    pdf.drawString(x0, y0 + 6, "1000 mm")


def _iter_gap_positions(
    *,
    drawing: PlanDrawing,
    line_by_id: dict,
):
    openings = associate_openings_to_walls(lines=drawing.lines, objects=drawing.objects)
    by_wall: dict[str, list] = {}
    for assoc in openings:
        by_wall.setdefault(assoc.wall_id, []).append(assoc)
    for wall_id, wall_openings in by_wall.items():
        line = line_by_id.get(wall_id)
        if line is None:
            continue
        wall_length_mm = math.hypot(line.x2 - line.x1, line.y2 - line.y1)
        if wall_length_mm < _MIN_GAP_MM:
            continue
        spans = sorted(wall_openings, key=lambda item: item.span_start_mm)
        cursor = 0.0
        for opening in spans:
            if opening.span_start_mm - cursor >= _MIN_GAP_MM:
                yield {
                    "line": line,
                    "start_mm": cursor,
                    "end_mm": opening.span_start_mm,
                }
            cursor = max(cursor, opening.span_end_mm)
        if wall_length_mm - cursor >= _MIN_GAP_MM:
            yield {
                "line": line,
                "start_mm": cursor,
                "end_mm": wall_length_mm,
            }


def _point_on_wall(*, line, along_mm: float) -> tuple[float, float]:
    dx = line.x2 - line.x1
    dy = line.y2 - line.y1
    length = math.hypot(dx, dy)
    if length < _MIN_GAP_MM:
        return line.x1, line.y1
    ux = dx / length
    uy = dy / length
    return line.x1 + ux * along_mm, line.y1 + uy * along_mm


def _outward_normal(
    *,
    line,
    reference_point: tuple[float, float],
    centroid: tuple[float, float],
) -> tuple[float, float]:
    dx = line.x2 - line.x1
    dy = line.y2 - line.y1
    length = math.hypot(dx, dy)
    if length < _MIN_GAP_MM:
        return 0.0, 1.0
    nx = -dy / length
    ny = dx / length
    to_centroid = (centroid[0] - reference_point[0], centroid[1] - reference_point[1])
    if nx * to_centroid[0] + ny * to_centroid[1] > 0:
        nx = -nx
        ny = -ny
    return nx, ny


def _plan_centroid(lines) -> tuple[float, float]:
    sum_x = 0.0
    sum_y = 0.0
    for line in lines:
        sum_x += (line.x1 + line.x2) / 2
        sum_y += (line.y1 + line.y2) / 2
    count = len(lines)
    return sum_x / count, sum_y / count
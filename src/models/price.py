from decimal import ROUND_HALF_UP, Decimal


def quantize_price(value: Decimal) -> Decimal:
    """Round a CZK amount to two decimal places, half up."""
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

import math

from .models import Item

TAX = 0.2


def total_price(items):
    def with_tax(amount):
        return round_up(amount * (1 + TAX))

    return with_tax(sum(item.price for item in items))


def round_up(value):
    return math.ceil(value)


def apply_discount(total, percent):
    return round_up(total * (1 - percent / 100))


def sample():
    return Item("pen", 2)

import os

import numpy as np

import helpers
import shop.pricing as pricing
from missing_pkg.sub import thing
from shop import Cart


class Report(Cart):
    def label_all(self, things):
        return [thing.label() for thing in things]


def build(cart):
    rows = [helpers.format_line("total", pricing.total_price(cart.items))]
    rows.append(np.array([1]).tolist())
    rows.append(os.getcwd())
    return thing(rows)


build(Report("x"))

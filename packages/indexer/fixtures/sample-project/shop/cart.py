from . import pricing
from .models import Base, Item
from .pricing import apply_discount as discount
from .util.text import slugify


class Cart(Base):
    def __init__(self, owner):
        super().__init__(owner)
        self.items = []

    def add(self, name, price):
        item = Item(name, price)
        self.items.append(item)
        return item

    def total(self, percent=0):
        amount = pricing.total_price(self.items)
        if percent:
            amount = discount(amount, percent)
        return amount

    def summary(self):
        lines = [item.describe() for item in self.items]
        lines.append(self.describe())
        return slugify(self.name) + str(self.total()) + self.missing()

    def run(self, callback):
        callback(self)
        self.logger.render(self)

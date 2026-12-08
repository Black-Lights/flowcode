class Base:
    def __init__(self, name):
        self.name = name

    def describe(self):
        return self.label()

    def label(self):
        return self.name


class Item(Base):
    def __init__(self, name, price):
        super().__init__(name)
        self.price = price

    def label(self):
        return f"{self.name}: {self.price}"

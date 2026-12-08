def slugify(text):
    return text.lower().replace(" ", "-")


class Renderer:
    def render(self, cart):
        return slugify(cart.summary())

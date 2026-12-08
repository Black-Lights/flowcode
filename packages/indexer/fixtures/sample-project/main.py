import shop
from shop import Cart
from shop.util import text


def main():
    cart = Cart("ada")
    cart.add("pen", 2)
    print(shop.pricing.total_price(cart.items))
    return text.slugify("Hello World")


if __name__ == "__main__":
    main()

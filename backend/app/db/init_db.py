from app.core.security import hash_password
from app.db.session import Base, engine
from app.models import Ad, AdImage, Category, User
from sqlalchemy.orm import Session

DEFAULT_VK_LINK = "https://vk.ru/tpunews"

CATEGORY_DEFAULT_IMAGES = {
    "study": "/assets/demo-books.svg",
    "tech": "/assets/demo-tech.svg",
    "dorm": "/assets/demo-dorm.svg",
    "clothes": "/assets/demo-clothes.svg",
    "sport": "/assets/demo-sport.svg",
    "other": "/assets/demo-other.svg",
}

DEFAULT_CATEGORIES = [
    ("Учеба и книги", "study"),
    ("Техника и гаджеты", "tech"),
    ("Для общаги и дома", "dorm"),
    ("Одежда и мерч", "clothes"),
    ("Спорт и отдых", "sport"),
    ("Другое", "other"),
]

DEMO_ADS = [
    {
        "title": "Учебник по высшей математике (Демидович + конспекты)",
        "description": (
            "Отличное состояние, все страницы на месте. В подарок отдам "
            "распечатанные шпаргалки и решения типовых расчётов за 1-2 семестр."
        ),
        "price": 450,
        "deal_type": "sale",
        "condition": "used",
        "dormitory": "Общежитие №12",
        "category_slug": "study",
        "image_url": "/assets/demo-books.svg",
    },
    {
        "title": "Электрический чайник Xiaomi 1.5л",
        "description": (
            "Быстро кипятит, двойные стенки (не обжигает руки), чистый внутри. "
            "Продаю в связи с переездом."
        ),
        "price": 1200,
        "deal_type": "sale",
        "condition": "used",
        "dormitory": "Общежитие №16",
        "category_slug": "dorm",
        "image_url": "/assets/demo-dorm.svg",
    },
    {
        "title": "Толстовка с мерчем ТПУ (размер M)",
        "description": (
            "Новая зелёная худи с символикой Политеха, надевал один раз на посвящение. "
            "Тёплый хлопок, без катышков."
        ),
        "price": 1800,
        "deal_type": "sale",
        "condition": "new",
        "dormitory": "Общежитие №1",
        "category_slug": "clothes",
        "image_url": "/assets/demo-clothes.svg",
    },
    {
        "title": "Набор проводов USB-C / HDMI и переходники",
        "description": (
            "Отдам даром лишние кабели после сборки ПК: два HDMI, один DisplayPort "
            "и удлинитель USB. Забирать вечером на вахте."
        ),
        "price": 0,
        "deal_type": "free",
        "condition": "used",
        "dormitory": "Общежитие №14",
        "category_slug": "tech",
        "image_url": "/assets/demo-tech.svg",
    },
    {
        "title": "Научный калькулятор Casio fx-991EX",
        "description": (
            "Считает матрицы, интегралы и комплексные числа — незаменимая вещь "
            "на физике и ТОЭ. Возможен обмен на настольную лампу."
        ),
        "price": 0,
        "deal_type": "exchange",
        "condition": "used",
        "dormitory": "Общежитие №12",
        "category_slug": "tech",
        "image_url": "/assets/demo-tech.svg",
    },
    {
        "title": "Настольная LED-лампа с регулировкой яркости",
        "description": (
            "Три режима температуры света, питание от USB, гибкая ножка. "
            "Идеальна для подготовки к сессии ночью, соседям не мешает."
        ),
        "price": 700,
        "deal_type": "sale",
        "condition": "new",
        "dormitory": "Общежитие №15",
        "category_slug": "dorm",
        "image_url": "/assets/demo-dorm.svg",
    },
]


def init_db(db: Session) -> None:
    Base.metadata.create_all(bind=engine)

    slug_to_cat: dict[str, Category] = {}
    for name, slug in DEFAULT_CATEGORIES:
        cat = db.query(Category).filter(Category.slug == slug).first()
        if cat is None:
            cat = Category(name=name, slug=slug)
            db.add(cat)
            db.flush()
        slug_to_cat[slug] = cat
    db.commit()

    demo_user = db.query(User).filter(User.email == "demo@tpu.ru").first()
    if demo_user is None:
        demo_user = User(
            email="demo@tpu.ru",
            name="Студент ТПУ",
            hashed_password=hash_password("demo1234"),
            vk_link=DEFAULT_VK_LINK,
            dormitory="Общежитие №12",
        )
        db.add(demo_user)
        db.commit()
        db.refresh(demo_user)
    elif demo_user.vk_link == "https://vk.com/tpu_ru":
        demo_user.vk_link = DEFAULT_VK_LINK
        for ad in db.query(Ad).filter(Ad.user_id == demo_user.id).all():
            if ad.vk_link == "https://vk.com/tpu_ru":
                ad.vk_link = DEFAULT_VK_LINK
        db.commit()

    if db.query(Ad).first() is None:
        for item in DEMO_ADS:
            cat = slug_to_cat[item["category_slug"]]
            ad = Ad(
                title=item["title"],
                description=item["description"],
                price=item["price"],
                deal_type=item["deal_type"],
                condition=item["condition"],
                dormitory=item["dormitory"],
                vk_link=demo_user.vk_link,
                is_active=True,
                user_id=demo_user.id,
                category_id=cat.id,
            )
            db.add(ad)
            db.flush()
            db.add(AdImage(ad_id=ad.id, image_url=item["image_url"], position=0))
        db.commit()

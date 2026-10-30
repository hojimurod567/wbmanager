import json
from pathlib import Path
from typing import Dict, Any, List, Optional
from app.core.config import BASE_DIR

DB_FILE = BASE_DIR / "storage" / "products_database.json"

# Seed data extracted directly from the user's catalog & PDF labels
DEFAULT_PRODUCTS: Dict[int, Dict[str, Any]] = {
    140754320: {
        "nmId": 140754320,
        "title": "Макадамия в скорлупе 5А",
        "country": "Китай",
        "weight": "5 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    278027100: {
        "nmId": 278027100,
        "title": "Сушеная Маракуйя без сахара натуральная",
        "country": "Китай",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    205732916: {
        "nmId": 205732916,
        "title": "Конфеты камушки шоколадное драже",
        "country": "Турция",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    141177941: {
        "nmId": 141177941,
        "title": "Финики королевские Без сахара",
        "country": "Египет",
        "weight": "100 гр.",
        "shelfLife": "24 месяцев",
        "productionYear": "06.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    190172172: {
        "nmId": 190172172,
        "title": "Семечки в цветной шоколадной глазури",
        "country": "Россия",
        "weight": "100 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    148860107: {
        "nmId": 148860107,
        "title": "Макадамия в скорлупе 3А",
        "country": "Китай",
        "weight": "250 гр",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    141299660: {
        "nmId": 141299660,
        "title": "Кешью очищенный сырой",
        "country": "Вьетнам",
        "weight": "100 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    140944434: {
        "nmId": 140944434,
        "title": "Грецкий орех в скорлупе (Чили)",
        "country": "Чили",
        "weight": "2 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    141969401: {
        "nmId": 141969401,
        "title": "Грецкий орех в скорлупе (Китай)",
        "country": "Китай",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    140674754: {
        "nmId": 140674754,
        "title": "Семечки тыквенные очищенные",
        "country": "Китай",
        "weight": "250 гр",
        "shelfLife": "12 месяцев",
        "productionYear": "04.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    148822295: {
        "nmId": 148822295,
        "title": "Семечки неочищенные подсолнечника",
        "country": "Россия",
        "weight": "4 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    144281048: {
        "nmId": 144281048,
        "title": "Кешью в белой шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    306758870: {
        "nmId": 306758870,
        "title": "Манго драже с темной шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    229591798: {
        "nmId": 229591798,
        "title": "Ирис зеленое Яблоко",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "04.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    230032970: {
        "nmId": 230032970,
        "title": "Ирис ассорти в шоколадной глазури",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    229479985: {
        "nmId": 229479985,
        "title": "Ирис мякоть кокоса",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    229604445: {
        "nmId": 229604445,
        "title": "Ирис спелая клубника",
        "country": "Россия",
        "weight": "100 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    219623269: {
        "nmId": 219623269,
        "title": "Ирис сочный манго",
        "country": "Россия",
        "weight": "500 гр",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    219516430: {
        "nmId": 219516430,
        "title": "Миндаль «АКВАРЕЛЬ» в бельгийском молочном шоколаде",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143134388: {
        "nmId": 143134388,
        "title": "Кумкват сушеный вяленый зеленый (в сиропе)",
        "country": "Китай",
        "weight": "1 кг.",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143765709: {
        "nmId": 143765709,
        "title": "Кумкват сушенный вяленый красный (в сиропе)",
        "country": "Китай",
        "weight": "500 гр",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    225080862: {
        "nmId": 225080862,
        "title": "Урюк с косточкой натуральная",
        "country": "Таджикистан",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "07.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    224105843: {
        "nmId": 224105843,
        "title": "Урюк натуральная сахарная",
        "country": "Таджикистан",
        "weight": "1 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "12.2023 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    151260827: {
        "nmId": 151260827,
        "title": "Курага натуральная сахарная",
        "country": "Таджикистан",
        "weight": "1 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    141862008: {
        "nmId": 141862008,
        "title": "Ореховая смесь Микс из орехов",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "04.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    150099441: {
        "nmId": 150099441,
        "title": "Миндаль со вкусом лимона Драже Экзотика",
        "country": "Россия",
        "weight": "2 кг.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142714260: {
        "nmId": 142714260,
        "title": "Киви сушеное цукаты натуральное",
        "country": "Китай",
        "weight": "250 гр.",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142693624: {
        "nmId": 142693624,
        "title": "Компотная смесь из сухофрукты",
        "country": "Узбекистан",
        "weight": "4 кг.",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    140995780: {
        "nmId": 140995780,
        "title": "Изюм в Разноцветной шоколадной глазури",
        "country": "Россия",
        "weight": "500 гр .",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    144442542: {
        "nmId": 144442542,
        "title": "Абрикос в белой шоколадной глазури",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    140993184: {
        "nmId": 140993184,
        "title": "Изюм в темной шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    144464384: {
        "nmId": 144464384,
        "title": "Цукаты из помело (Дольки)",
        "country": "Таиланд",
        "weight": "500 гр.",
        "shelfLife": "24 месяцев",
        "productionYear": "03.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143012662: {
        "nmId": 143012662,
        "title": "Томаты (Кизил) вяленые, сушеные помидоры",
        "country": "Китай",
        "weight": "100 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142065391: {
        "nmId": 142065391,
        "title": "Ягоды Годжи сушеные",
        "country": "Китай",
        "weight": "100 гр",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    148838713: {
        "nmId": 148838713,
        "title": "Миндаль в жемчужной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    224015542: {
        "nmId": 224015542,
        "title": "Арахис цветной в шоколадной глазури",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142121504: {
        "nmId": 142121504,
        "title": "Арахис жареный в сахарной глазури",
        "country": "Россия",
        "weight": "1 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142948072: {
        "nmId": 142948072,
        "title": "Кумкват (мандарин) сушеный с сахаром",
        "country": "Китай",
        "weight": "500 гр .",
        "shelfLife": "24 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143176703: {
        "nmId": 143176703,
        "title": "Кумкват сушеный желтый (в сиропе)",
        "country": "Китай",
        "weight": "1 кг.",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    144453702: {
        "nmId": 144453702,
        "title": "Папайя палочки (желтые)",
        "country": "Таиланд",
        "weight": "500 гр.",
        "shelfLife": "18 месяцев",
        "productionYear": "04.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    144459646: {
        "nmId": 144459646,
        "title": "Папайя сушеная красная (палочки)",
        "country": "Таиланд",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    147106007: {
        "nmId": 147106007,
        "title": "Фисташки с шафраном жареные",
        "country": "Иран",
        "weight": "1 кг.",
        "shelfLife": "18 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143524571: {
        "nmId": 143524571,
        "title": "Фундук в белой шоколадной глазури",
        "country": "Россия",
        "weight": "1 кг.",
        "shelfLife": "6 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142251060: {
        "nmId": 142251060,
        "title": "Арахис жареный в кокосовой глазури",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143436026: {
        "nmId": 143436026,
        "title": "Арахис в скорлупе жареный",
        "country": "Китай",
        "weight": "1 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    141885859: {
        "nmId": 141885859,
        "title": "Драже «Праздничное» Фундук серебро",
        "country": "Россия",
        "weight": "2 кг.",
        "shelfLife": "6 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    141299661: {
        "nmId": 141299661,
        "title": "Кешью неочищенный (жареный в кожуре)",
        "country": "Вьетнам",
        "weight": "250 гр",
        "shelfLife": "24 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143531152: {
        "nmId": 143531152,
        "title": "Фундук в темной шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    150727402: {
        "nmId": 150727402,
        "title": "Фундук в серебреном шоколаде Драже «Праздничное»",
        "country": "Россия",
        "weight": "250 гр",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142135902: {
        "nmId": 142135902,
        "title": "Банановые чипсы фруктовые",
        "country": "Филиппины",
        "weight": "100 гр.",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    225751655: {
        "nmId": 225751655,
        "title": "Банановые чипсы со вкусом барбекю",
        "country": "Филиппины",
        "weight": "100 гр.",
        "shelfLife": "18 месяцев",
        "productionYear": "10.2023 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    143123094: {
        "nmId": 143123094,
        "title": "Апельсин сушеный кольца (красные)",
        "country": "Иран",
        "weight": "50 гр.",
        "shelfLife": "24 месяцев",
        "productionYear": "01.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    140987689: {
        "nmId": 140987689,
        "title": "Апельсин сушеный кольца",
        "country": "Иран",
        "weight": "500 гр .",
        "shelfLife": "24 месяцев",
        "productionYear": "10.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    140605881: {
        "nmId": 140605881,
        "title": "Фундук сырой очищенный",
        "country": "Азербайджан",
        "weight": "100 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    322406114: {
        "nmId": 322406114,
        "title": "Фундук жареный очищенный",
        "country": "Азербайджан",
        "weight": "250 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142091433: {
        "nmId": 142091433,
        "title": "Арахис в белом сахаре",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "24 месяцев",
        "productionYear": "08.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143191167: {
        "nmId": 143191167,
        "title": "Семечки тыквенные неочищенные",
        "country": "Китай",
        "weight": "2 кг.",
        "shelfLife": "24 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    141845350: {
        "nmId": 141845350,
        "title": "Фундук сырой в скорлупе",
        "country": "Грузия",
        "weight": "2 кг",
        "shelfLife": "12 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    147111481: {
        "nmId": 147111481,
        "title": "Инжир сушеный натуральный",
        "country": "Турция",
        "weight": "1 кг.",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    144280901: {
        "nmId": 144280901,
        "title": "Клюква в темной шоколадной глазури",
        "country": "Россия",
        "weight": "1 кг .",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    145157510: {
        "nmId": 145157510,
        "title": "Курага Джамбо королевская",
        "country": "Турция",
        "weight": "1 кг.",
        "shelfLife": "24 месяцев",
        "productionYear": "04.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    144324611: {
        "nmId": 144324611,
        "title": "Кедровые орехи в скорлупе",
        "country": "Россия",
        "weight": "100 гр .",
        "shelfLife": "12 месяцев",
        "productionYear": "05.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    142438149: {
        "nmId": 142438149,
        "title": "Дыня сушеная кольца (чипсы)",
        "country": "Иран",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "05.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143186454: {
        "nmId": 143186454,
        "title": "Тыквенные семечки неочищенные",
        "country": "Китай",
        "weight": "500 гр.",
        "shelfLife": "18 месяцев",
        "productionYear": "11.2023г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    141878455: {
        "nmId": 141878455,
        "title": "Миндальные лепестки/хлопья",
        "country": "Чили",
        "weight": "250 гр",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    145012051: {
        "nmId": 145012051,
        "title": "Кумкват сушеный оранжевый (в сиропе)",
        "country": "Китай",
        "weight": "500 гр.",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143119838: {
        "nmId": 143119838,
        "title": "Манго сушеный оранжевый",
        "country": "Таиланд",
        "weight": "250 гр.",
        "shelfLife": "24 месяцев",
        "productionYear": "05.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    140620295: {
        "nmId": 140620295,
        "title": "Кешью очищенный жареный",
        "country": "Вьетнам",
        "weight": "1 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    145165337: {
        "nmId": 145165337,
        "title": "Фисташки очищенные сырые",
        "country": "Иран",
        "weight": "1 кг.",
        "shelfLife": "24 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    225719197: {
        "nmId": 225719197,
        "title": "Арахис в хрустящей корочке \"Сметана Лук\"",
        "country": "Россия",
        "weight": "500 гр",
        "shelfLife": "12 месяцев",
        "productionYear": "07.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142431176: {
        "nmId": 142431176,
        "title": "Арахис в темной шоколадной глазури",
        "country": "Россия",
        "weight": "1 кг.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    225336179: {
        "nmId": 225336179,
        "title": "Арахис в хрустящей корочке \"ВАСАБИ\"",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    143542339: {
        "nmId": 143542339,
        "title": "Вишня в белой шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    144721063: {
        "nmId": 144721063,
        "title": "Ореховая смесь",
        "country": "Россия",
        "weight": "1 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "06.2023 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    141862009: {
        "nmId": 141862009,
        "title": "Семена подсолнечника очищенные",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    224024491: {
        "nmId": 224024491,
        "title": "Арахис жареный соленый",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    146708432: {
        "nmId": 146708432,
        "title": "Пекан очищенный сырой",
        "country": "Мексика",
        "weight": "100 гр.",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    187549673: {
        "nmId": 187549673,
        "title": "Арахис ассорти в глазури праздничный",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    143637606: {
        "nmId": 143637606,
        "title": "Изюм Сояги крупный",
        "country": "Узбекистан",
        "weight": "250 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142136178: {
        "nmId": 142136178,
        "title": "Груша сушёная цельная",
        "country": "Армения",
        "weight": "100 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "03.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    140608093: {
        "nmId": 140608093,
        "title": "Бразильский орех сырой очищенный",
        "country": "Бразилия",
        "weight": "100 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    144434555: {
        "nmId": 144434555,
        "title": "Вишня в темной шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142433089: {
        "nmId": 142433089,
        "title": "Арахис в белой шоколадной глазури",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    175209392: {
        "nmId": 175209392,
        "title": "Изюм Малаяр сушеный",
        "country": "Афганистан",
        "weight": "2 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "06.2023г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    145346780: {
        "nmId": 145346780,
        "title": "Кумкват (мандарин) сахарной пудре",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143665100: {
        "nmId": 143665100,
        "title": "Фисташки жареные подсоленные",
        "country": "Иран",
        "weight": "250 гр",
        "shelfLife": "12 месяцев",
        "productionYear": "06.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    147633087: {
        "nmId": 147633087,
        "title": "Фруктово-Ореховая смесь Ассорти",
        "country": "Россия",
        "weight": "1 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "10.2023 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    232127208: {
        "nmId": 232127208,
        "title": "Подарочный набор \"Орехи в глазури\"",
        "country": "Россия",
        "weight": "1 кг.",
        "shelfLife": "6 месяцев",
        "productionYear": "03.10.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    231242207: {
        "nmId": 231242207,
        "title": "Подарочный набор \"Арахис в глазури\"",
        "country": "Россия",
        "weight": "700 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "26.01.2025 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    140602490: {
        "nmId": 140602490,
        "title": "Миндаль жареный",
        "country": "Чили",
        "weight": "100 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    317367588: {
        "nmId": 317367588,
        "title": "Драже «Праздничное» Миндаль ассорти",
        "country": "Россия",
        "weight": "100 гр",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    140507948: {
        "nmId": 140507948,
        "title": "Миндаль сырой очищенный",
        "country": "Чили",
        "weight": "2 кг.",
        "shelfLife": "24 месяцев",
        "productionYear": "04.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143179044: {
        "nmId": 143179044,
        "title": "Ананас сушеный кубики цветные",
        "country": "Китай",
        "weight": "500 гр",
        "shelfLife": "24 месяцев",
        "productionYear": "04.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    144307745: {
        "nmId": 144307745,
        "title": "Кедровый орех в темной шоколадной глазури",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    147123344: {
        "nmId": 147123344,
        "title": "Вишня вяленая сушеная",
        "country": "Китай",
        "weight": "250 гр",
        "shelfLife": "18 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    225732130: {
        "nmId": 225732130,
        "title": "Арахис в хрустящей корочке \"4-сыра\"",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    142439163: {
        "nmId": 142439163,
        "title": "Хурма сушеная фруктовые чипсы",
        "country": "Иран",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "04.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    141005021: {
        "nmId": 141005021,
        "title": "Чернослив без косточек сушеный",
        "country": "Молдавия",
        "weight": "250 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    140954617: {
        "nmId": 140954617,
        "title": "Хурма сушеная без сахара",
        "country": "Армения",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "02.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    223145880: {
        "nmId": 223145880,
        "title": "Грецкий орех очищенный (Китай)",
        "country": "Китай",
        "weight": "250 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "04.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    140620298: {
        "nmId": 140620298,
        "title": "Кешью жареный со специями",
        "country": "Россия",
        "weight": "1 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "06.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143517977: {
        "nmId": 143517977,
        "title": "Миндаль в белой шоколадной глазури",
        "country": "Россия",
        "weight": "100 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    147643983: {
        "nmId": 147643983,
        "title": "Вишня RED CHERRY в шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    151147294: {
        "nmId": 151147294,
        "title": "Ананас цукаты листики цветные",
        "country": "Таиланд",
        "weight": "1 кг",
        "shelfLife": "24 месяцев",
        "productionYear": "06.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    150731352: {
        "nmId": 150731352,
        "title": "Фундук в бронзовом Драже «Праздничное»",
        "country": "Россия",
        "weight": "2 кг.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    290710107: {
        "nmId": 290710107,
        "title": "Апельсиновая корочка в шоколаде",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143129780: {
        "nmId": 143129780,
        "title": "Ананас сушеный кольца",
        "country": "Таиланд",
        "weight": "250 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "03.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    142072220: {
        "nmId": 142072220,
        "title": "Арахис жареный без соли",
        "country": "Узбекистан",
        "weight": "2 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "05.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    141242203: {
        "nmId": 141242203,
        "title": "Изюм в белой шоколадной глазури",
        "country": "Россия",
        "weight": "500 гр",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    161409851: {
        "nmId": 161409851,
        "title": "Фрутомикс №1 жевательные конфеты",
        "country": "Китай",
        "weight": "100 гр.",
        "shelfLife": "18 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    228662439: {
        "nmId": 228662439,
        "title": "Перепелиные яйца (р) Арахис в шоколадной глазури",
        "country": "Турция",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "04.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    150110151: {
        "nmId": 150110151,
        "title": "Фрутомикс №3 жевательные конфеты",
        "country": "Китай",
        "weight": "100 гр.",
        "shelfLife": "18 месяцев",
        "productionYear": "01.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    150147325: {
        "nmId": 150147325,
        "title": "Фрутомикс №2 жевательные конфеты",
        "country": "Китай",
        "weight": "250 гр.",
        "shelfLife": "18 месяцев",
        "productionYear": "01.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    141845924: {
        "nmId": 141845924,
        "title": "Пекан жареный в скорлупе",
        "country": "Китай",
        "weight": "500 гр.",
        "shelfLife": "24 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    145477000: {
        "nmId": 145477000,
        "title": "Драже «Праздничное» Арахис золото",
        "country": "Россия",
        "weight": "1 кг",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    161675433: {
        "nmId": 161675433,
        "title": "Клюква в белой шоколадной глазури",
        "country": "Россия",
        "weight": "2 кг",
        "shelfLife": "6 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    187949683: {
        "nmId": 187949683,
        "title": "Шоколадно-молочная халва с фисташкой",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "3 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    234200437: {
        "nmId": 234200437,
        "title": "Семена льна",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "24 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    234209174: {
        "nmId": 234209174,
        "title": "Кунжут черный",
        "country": "Индия",
        "weight": "100 гр",
        "shelfLife": "24 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    225971069: {
        "nmId": 225971069,
        "title": "Ананас драже с темной шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    225073933: {
        "nmId": 225073933,
        "title": "Клубника сушеная (чипсы)",
        "country": "Иран",
        "weight": "100 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    143618097: {
        "nmId": 143618097,
        "title": "Арахис сырой бланшированный",
        "country": "Китай",
        "weight": "2кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    224031408: {
        "nmId": 224031408,
        "title": "Клубника вяленая сушеная",
        "country": "Россия",
        "weight": "1 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "08.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    220087587: {
        "nmId": 220087587,
        "title": "Ананас цукат в белой шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    221239447: {
        "nmId": 221239447,
        "title": "Лимонные корочки цукат в шоколаде",
        "country": "Италия",
        "weight": "250 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    205725132: {
        "nmId": 205725132,
        "title": "Посыпка кондитерская рисовые шарики L",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    144295172: {
        "nmId": 144295172,
        "title": "Абрикос в темной шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "09.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    187958350: {
        "nmId": 187958350,
        "title": "Халва узбекская молочная с фисташками",
        "country": "Россия",
        "weight": "1 кг.",
        "shelfLife": "3 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    178905303: {
        "nmId": 178905303,
        "title": "Ананас цукаты цветные таблетки",
        "country": "Таиланд",
        "weight": "500 гр.",
        "shelfLife": "24 месяцев",
        "productionYear": "06.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    182565208: {
        "nmId": 182565208,
        "title": "Фундук в жемчужной глазури",
        "country": "Россия",
        "weight": "100 гр",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    182985554: {
        "nmId": 182985554,
        "title": "Арахис в жемчужной глазури",
        "country": "Россия",
        "weight": "2 кг.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    185360713: {
        "nmId": 185360713,
        "title": "Клюква вяленая сушеная",
        "country": "США",
        "weight": "1 кг.",
        "shelfLife": "24 месяцев",
        "productionYear": "10.2024г .",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    184231549: {
        "nmId": 184231549,
        "title": "Драже «Праздничное» Миндаль золото",
        "country": "Россия",
        "weight": "2 кг.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    185521483: {
        "nmId": 185521483,
        "title": "Кокосовый кубик сушеный 08-10 мм",
        "country": "Таиланд",
        "weight": "1 кг.",
        "shelfLife": "21 месяцев",
        "productionYear": "08 .2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    186529659: {
        "nmId": 186529659,
        "title": "Банановые чипсы в шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    187147005: {
        "nmId": 187147005,
        "title": "Смесь семян для салатов и выпечки",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "07.2024г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    187776128: {
        "nmId": 187776128,
        "title": "Апельсиновые корочки цукат из апельсина",
        "country": "Италия",
        "weight": "250 гр",
        "shelfLife": "12 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    188547290: {
        "nmId": 188547290,
        "title": "Кедровый орех в белой шоколадной глазури",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    188641758: {
        "nmId": 188641758,
        "title": "Ананас драже с белой шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    187558281: {
        "nmId": 187558281,
        "title": "Клюква в бельгийском шоколаде",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    187550292: {
        "nmId": 187550292,
        "title": "Арахис ассорти в шоколадной глазури",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    190183519: {
        "nmId": 190183519,
        "title": "Семечки в темной шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    190162633: {
        "nmId": 190162633,
        "title": "Посыпка кондитерская рисовые шарики 2-4 мм",
        "country": "Россия",
        "weight": "250 гр.",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    190180644: {
        "nmId": 190180644,
        "title": "Семечки в белой шоколадной глазури",
        "country": "Россия",
        "weight": "250 гр",
        "shelfLife": "6 месяцев",
        "productionYear": "12.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    150541235: {
        "nmId": 150541235,
        "title": "Пастила фруктовая яблочная без сахара",
        "country": "Россия",
        "weight": "1 кг.",
        "shelfLife": "12 месяцев",
        "productionYear": "06.2023 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    206112048: {
        "nmId": 206112048,
        "title": "Арахис жареный со специями",
        "country": "Россия",
        "weight": "500 гр.",
        "shelfLife": "12 месяцев",
        "productionYear": "11.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.abcnuts.ru"
    },
    149003768: {
        "nmId": 149003768,
        "title": "Миндальные лепестки 100 гр /хлопья Свежий урожай",
        "country": "Чили",
        "weight": "100 г",
        "shelfLife": "1 год",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    },
    227652744: {
        "nmId": 227652744,
        "title": "Семечки тыквенные очищенные отборный 100 г",
        "country": "Китай",
        "weight": "100 г",
        "shelfLife": "1 год",
        "productionYear": "09.2024 г.",
        "email": "info@abcnuts.ru",
        "website": "www.eastnuts.ru"
    }
}


class ProductDatabase:
    def __init__(self):
        self.products: Dict[int, Dict[str, Any]] = {}
        self.load()

    def load(self):
        if DB_FILE.exists():
            try:
                with open(DB_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    self.products = {int(k): v for k, v in data.items()}
            except Exception:
                self.products = dict(DEFAULT_PRODUCTS)
        else:
            self.products = dict(DEFAULT_PRODUCTS)
            self.save()

    def save(self):
        DB_FILE.parent.mkdir(exist_ok=True)
        with open(DB_FILE, "w", encoding="utf-8") as f:
            json.dump(self.products, f, ensure_ascii=False, indent=2)

    def get(self, nm_id: int) -> Optional[Dict[str, Any]]:
        return self.products.get(nm_id)

    def set(self, nm_id: int, data: Dict[str, Any]):
        self.products[nm_id] = data
        self.save()

    def update(self, nm_id: int, partial_data: Dict[str, Any]):
        if nm_id in self.products:
            self.products[nm_id].update(partial_data)
        else:
            self.products[nm_id] = partial_data
        self.save()

    def get_all(self) -> List[Dict[str, Any]]:
        return list(self.products.values())


product_db = ProductDatabase()

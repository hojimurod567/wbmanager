from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_root():
    res = client.get("/")
    assert res.status_code == 200
    print("[OK] Root endpoint:", res.json())

def test_settings():
    res = client.get("/api/settings")
    assert res.status_code == 200
    data = res.json()
    print("[OK] Settings endpoint:", data)
    assert "demo_mode" in data

def test_orders():
    res = client.get("/api/orders")
    assert res.status_code == 200
    data = res.json()
    print(f"[OK] Orders endpoint returned {len(data['orders'])} orders. Stats:", data['stats'])
    assert len(data['orders']) > 0

def test_stickers():
    # Test getting stickers for mock orders
    res = client.post("/api/stickers", json={
        "orders": [198273645, 198273646],
        "type": "svg",
        "width": 58,
        "height": 40
    })
    assert res.status_code == 200
    data = res.json()
    print(f"[OK] Stickers endpoint returned {data['count']} stickers. Is mock:", data['is_mock'])
    for s in data['stickers']:
        assert "file" in s
        assert len(s["file"]) > 20
        print(f"   - Order {s['orderId']}: Part A={s['partA']}, Part B={s['partB']}, Barcode={s['barcode']}")

if __name__ == "__main__":
    test_root()
    test_settings()
    test_orders()
    test_stickers()
    print("\n[OK] All Backend API tests PASSED successfully!")

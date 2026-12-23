def test_fastapi_app_registers_health_and_business_routes():
    import main

    paths = {route.path for route in main.app.routes}
    assert "/" in paths
    assert "/health" in paths
    assert "/api/products" in paths
    assert "/api/sales" in paths
    assert "/api/dashboard/summary" in paths

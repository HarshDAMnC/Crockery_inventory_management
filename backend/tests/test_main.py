def test_fastapi_app_registers_health_and_business_routes():
    import main

    # Inspect FastAPI's generated OpenAPI path map instead of assuming every
    # entry in app.routes is an APIRoute (recent FastAPI versions also include
    # internal router containers in that collection).
    paths = set(main.app.openapi()["paths"])
    assert "/" in paths
    assert "/health" in paths
    assert "/api/products" in paths
    assert "/api/sales" in paths
    assert "/api/dashboard/summary" in paths

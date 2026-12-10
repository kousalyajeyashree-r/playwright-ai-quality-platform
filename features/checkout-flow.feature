Feature: E-Commerce Express Checkout & Order Resilience
  Domain: E-Commerce & Logistics

  @smoke @e2e @checkout
  Scenario: CHK-01 - Customer completes express checkout with SAVE10 promo code
    Given NovaCart storefront is loaded with in-stock electronics SKUs
    And Customer adds SKU-101 ($79.99) to cart
    When Customer applies promo code SAVE10
    And Customer submits shipping details and places the order
    Then Order confirmation banner displays generated ORD-* ID
    And GET /api/orders/:id matches UI total ($71.99) and OrderResponseSchema

  @resilience @fault-injection
  Scenario: CHK-02 - Catalog microservice 503 outage renders accessible fallback alert
    Given Network fault injector returns HTTP 503 for GET /api/products
    When Customer opens storefront landing page
    Then Alert banner informs customer that catalog service is unavailable (503)
    And No uncaught browser pageerror exceptions are emitted

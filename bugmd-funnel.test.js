// BugMD Pest Defense Pro — Quiz Funnel E2E Test
// Tests the full flow: password → quiz → plan selection → cart
// Run with: npx playwright test bugmd-funnel.test.js

import { test, expect } from "@playwright/test";

// Reduce bot detection signals
test.use({
  javaScriptEnabled: true,
  bypassCSP: true,
});

const BASE_URL = "https://bugmd-pest-defense-pro-2.myshopify.com";
const QUIZ_URL = `${BASE_URL}/pages/get-started`;
const STORE_PASSWORD = process.env.STORE_PASSWORD || "BugMD@2025!";

// ── Variant IDs (must match quiz-funnel.liquid) ───────────────────────────
const VARIANT_IDS = {
  annual: "45169959731247",
  quarterly: "45170198675503",
  otp: "45170198708271",
};

// ── Helper: bypass Shopify password page ─────────────────────────────────
async function bypassPassword(page) {
  await page.goto(BASE_URL);
  const passwordInput = page.locator('input[type="password"]');
  if (await passwordInput.isVisible()) {
    await passwordInput.fill(STORE_PASSWORD);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(`${BASE_URL}/**`);
  }
}

// ── Helper: complete the quiz steps ──────────────────────────────────────
async function completeQuiz(page, { zip, pests, homeSize, severity }) {
  // Step 1 — ZIP
  await page.fill("#zip-input", zip);
  await page.click("#zip-btn");
  await expect(page.locator("#step-2")).toBeVisible();

  // Step 2 — Pests
  for (const pest of pests) {
    await page.locator(`.qf__pest-btn[data-id="${pest}"]`).click();
  }
  await page.click("#pest-btn");
  await expect(page.locator("#step-3")).toBeVisible();

  // Step 3 — Home size (auto-advances)
  await page.locator(`.qf__card[data-size="${homeSize}"]`).click();
  await expect(page.locator("#step-4")).toBeVisible();

  // Step 4 — Severity (auto-advances to loading then offer)
  await page.locator(`.qf__card[data-severity="${severity}"]`).click();
  await expect(page.locator("#step-loading")).toBeVisible();
  await expect(page.locator("#step-5")).toBeVisible({ timeout: 5000 });
}

// ════════════════════════════════════════════════════════════════════════
// TEST SUITE
// ════════════════════════════════════════════════════════════════════════

test.describe("BugMD Quiz Funnel", () => {
  test.beforeEach(async ({ page }) => {
    // Clear cart before each test
    await bypassPassword(page);
    await page.goto(`${BASE_URL}/cart/clear.js`, { method: "POST" });
    await page.goto(QUIZ_URL);
  });

  // ── Test 1: ZIP validation ──────────────────────────────────────────
  test("ZIP — rejects invalid input, accepts valid 5-digit ZIP", async ({
    page,
  }) => {
    const input = page.locator("#zip-input");
    const btn = page.locator("#zip-btn");

    // Button disabled on load
    await expect(btn).toBeDisabled();

    // Invalid: 4 digits
    await input.fill("9021");
    await expect(btn).toBeDisabled();

    // Valid: 5 digits
    await input.fill("90210");
    await expect(btn).toBeEnabled();
  });

  // ── Test 2: Full flow — small home → quarterly pre-selected ─────────
  test("Small home routes to quarterly plan pre-selected", async ({ page }) => {
    await completeQuiz(page, {
      zip: "90210",
      pests: ["ants", "spiders"],
      homeSize: "small",
      severity: "moderate",
    });

    // Quarterly should be pre-selected for small homes
    const quarterlyPlan = page.locator("#plan-quarterly");
    await expect(quarterlyPlan).toHaveClass(/selected/);

    // Annual should NOT be selected
    const annualPlan = page.locator("#plan-annual");
    await expect(annualPlan).not.toHaveClass(/selected/);

    // Cart button shows $45
    await expect(page.locator("#cart-price")).toHaveText("45");
  });

  // ── Test 3: Full flow — large home → annual pre-selected ────────────
  test("Large home routes to annual plan pre-selected", async ({ page }) => {
    await completeQuiz(page, {
      zip: "10001",
      pests: ["cockroaches", "mosquitoes"],
      homeSize: "large",
      severity: "heavy",
    });

    // Annual should be pre-selected for large homes
    const annualPlan = page.locator("#plan-annual");
    await expect(annualPlan).toHaveClass(/selected/);

    // Badge should say "Recommended for your home"
    const badge = page.locator("#plan-annual .qf__plan-badge");
    await expect(badge).toHaveText("Recommended for your home");

    // Cart button shows $140
    await expect(page.locator("#cart-price")).toHaveText("140");
  });

  // ── Test 4: Plan switching updates cart price ────────────────────────
  test("Switching plans updates the cart button price", async ({ page }) => {
    await completeQuiz(page, {
      zip: "90210",
      pests: ["ants"],
      homeSize: "small",
      severity: "light",
    });

    // Default: quarterly = $45
    await expect(page.locator("#cart-price")).toHaveText("45");

    // Switch to annual
    await page.locator("#plan-annual").click();
    await expect(page.locator("#cart-price")).toHaveText("140");

    // Switch to one-time
    await page.locator("#plan-otp").click();
    await expect(page.locator("#cart-price")).toHaveText("55");
  });

  // ── Test 5: Correct variant added to cart (quarterly) ───────────────
  test("Quarterly plan adds correct variant to cart", async ({ page }) => {
    await completeQuiz(page, {
      zip: "90210",
      pests: ["ants", "spiders"],
      homeSize: "small",
      severity: "moderate",
    });

    // Quarterly already pre-selected — click add to cart
    await page.click("#add-cart-btn");
    await page.waitForURL(`${BASE_URL}/cart`);

    // Verify cart via API
    const cart = await page.evaluate(async () => {
      const res = await fetch("/cart.js");
      return res.json();
    });

    expect(cart.items).toHaveLength(1);
    expect(String(cart.items[0].variant_id)).toBe(VARIANT_IDS.quarterly);
    expect(cart.items[0].price).toBe(4500); // Shopify stores price in cents
  });

  // ── Test 6: Correct variant added to cart (annual) ──────────────────
  test("Annual plan adds correct variant to cart", async ({ page }) => {
    await completeQuiz(page, {
      zip: "10001",
      pests: ["cockroaches"],
      homeSize: "large",
      severity: "heavy",
    });

    // Annual already pre-selected
    await page.click("#add-cart-btn");
    await page.waitForURL(`${BASE_URL}/cart`);

    const cart = await page.evaluate(async () => {
      const res = await fetch("/cart.js");
      return res.json();
    });

    expect(cart.items).toHaveLength(1);
    expect(String(cart.items[0].variant_id)).toBe(VARIANT_IDS.annual);
    expect(cart.items[0].price).toBe(14000);
  });

  // ── Test 7: Correct variant added to cart (one-time) ────────────────
  test("One-time plan adds correct variant to cart", async ({ page }) => {
    await completeQuiz(page, {
      zip: "90210",
      pests: ["ants"],
      homeSize: "small",
      severity: "light",
    });

    // Switch to one-time
    await page.locator("#plan-otp").click();
    await expect(page.locator("#cart-price")).toHaveText("55");

    await page.click("#add-cart-btn");
    await page.waitForURL(`${BASE_URL}/cart`);

    const cart = await page.evaluate(async () => {
      const res = await fetch("/cart.js");
      return res.json();
    });

    expect(cart.items).toHaveLength(1);
    expect(String(cart.items[0].variant_id)).toBe(VARIANT_IDS.otp);
    expect(cart.items[0].price).toBe(5500);
  });

  // ── Test 8: Quiz answers stored as line item properties ─────────────
  test("Cart line item contains quiz answers as properties", async ({
    page,
  }) => {
    await completeQuiz(page, {
      zip: "90210",
      pests: ["ants", "spiders"],
      homeSize: "small",
      severity: "moderate",
    });

    await page.click("#add-cart-btn");
    await page.waitForURL(`${BASE_URL}/cart`);

    const cart = await page.evaluate(async () => {
      const res = await fetch("/cart.js");
      return res.json();
    });

    const props = cart.items[0].properties;
    expect(props["ZIP Code"]).toBe("90210");
    expect(props["Pests"]).toContain("ants");
    expect(props["Home Size"]).toBe("small");
    expect(props["Severity"]).toBe("moderate");
  });

  // ── Test 9: Back navigation works ───────────────────────────────────
  test("Back buttons return to correct previous step", async ({ page }) => {
    // Go to step 2
    await page.fill("#zip-input", "90210");
    await page.click("#zip-btn");
    await expect(page.locator("#step-2")).toBeVisible();

    // Go back to step 1
    await page.click("#back-1");
    await expect(page.locator("#step-1")).toBeVisible();
  });

  // ── Test 10: Pest step requires at least one selection ──────────────
  test("Continue button on pest step is disabled until a pest is selected", async ({
    page,
  }) => {
    await page.fill("#zip-input", "90210");
    await page.click("#zip-btn");

    const pestBtn = page.locator("#pest-btn");
    await expect(pestBtn).toBeDisabled();

    await page.locator('.qf__pest-btn[data-id="ants"]').click();
    await expect(pestBtn).toBeEnabled();
  });
});

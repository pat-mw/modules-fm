"""
Capture docs screenshots for apps/docs/public/page-builder/*.

Run the local stack first (Supabase up, `pnpm db:seed`, `pnpm dev` on :3000),
then:

    python3 scripts/capture-page-builder-docs.py

Saves PNGs under apps/docs/public/page-builder/ that the new
"Page Builder" doc (apps/docs/content/docs/page-builder.mdx) references.
Logs in as the seeded dev user (`pat@modules.fm` from .env.local) and
drives the builder through a deterministic sequence of states so the
screenshots are reproducible across runs.

If the seed produced different content (e.g. an edited hero headline
from a previous preview session), the script restores Home's headline
to "Hello from the demo artist" before capturing so the screenshots
match the canonical seeded state.
"""

from __future__ import annotations

import os
import pathlib
from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "apps" / "docs" / "public" / "page-builder"
OUT_DIR.mkdir(parents=True, exist_ok=True)

EMAIL = os.environ.get("TEST_USER_EMAIL", "pat@modules.fm")
PASSWORD = os.environ.get("TEST_USER_PASSWORD", "Hello_123")
BASE = os.environ.get("DOCS_CAPTURE_BASE_URL", "http://localhost:3000")

HOME_PAGE_ID = "00000000-0000-0000-0000-0000000000b1"
CANONICAL_HEADLINE = "Hello from the demo artist"


def log(msg: str) -> None:
    print(f"[capture] {msg}")


def main() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()

        # Log in.
        page.goto(f"{BASE}/login")
        page.fill("input[name=email]", EMAIL)
        page.fill("input[name=password]", PASSWORD)
        page.click("button[type=submit]")
        page.wait_for_url(f"{BASE}/dashboard", timeout=15_000)
        log("logged in")

        # Capture: pages list.
        page.goto(f"{BASE}/dashboard/pages")
        page.wait_for_selector("tbody tr", timeout=10_000)
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT_DIR / "list.png"), full_page=True)
        log("saved list.png")

        # Navigate to Home builder, restore canonical headline if drift.
        page.goto(f"{BASE}/dashboard/pages/{HOME_PAGE_ID}")
        page.wait_for_selector("[data-module=hero]", timeout=10_000)
        page.wait_for_timeout(400)

        # Select the hero and restore its headline if needed.
        page.click("[data-module=hero] >> xpath=ancestor::div[contains(@class,'cursor-pointer')][1]")
        page.wait_for_timeout(300)
        headline_input = page.locator("aside input[type=text]").first
        try:
            current = headline_input.input_value(timeout=2_000)
        except PWTimeout:
            current = None
        if current and current != CANONICAL_HEADLINE:
            headline_input.fill(CANONICAL_HEADLINE)
            page.wait_for_timeout(1_500)  # let the debounced save flush
            log(f"restored headline from '{current}' → '{CANONICAL_HEADLINE}'")

        # Capture: builder with block selected (three-pane view).
        page.screenshot(path=str(OUT_DIR / "builder.png"), full_page=False)
        log("saved builder.png")

        # Capture: palette PAGE tab (outline). Add a second block so the
        # outline demonstrates the reorderable list.
        # Click the Blocks tab's Add Hero button to append a second block.
        page.click('aside button[title^="Add Hero"]')
        page.wait_for_timeout(1_800)
        # Switch palette to PAGE tab.
        page.get_by_role("button", name="Page", exact=True).click()
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT_DIR / "outline.png"), full_page=False)
        log("saved outline.png")

        # Capture: page settings dialog.
        page.click('button[title="Page settings"]')
        page.wait_for_selector('[role=dialog]', timeout=5_000)
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT_DIR / "settings.png"), full_page=False)
        log("saved settings.png")
        # Close dialog.
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)

        # Capture: new-page dialog from list.
        page.goto(f"{BASE}/dashboard/pages")
        page.wait_for_selector("tbody tr", timeout=10_000)
        page.wait_for_timeout(300)
        page.get_by_role("button", name="New page").click()
        page.wait_for_selector('[role=dialog]', timeout=5_000)
        page.fill("#new-page-title", "About the record")
        page.wait_for_timeout(300)  # let the auto-slug fire on blur
        page.locator("#new-page-title").blur()
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT_DIR / "new-page-dialog.png"), full_page=False)
        log("saved new-page-dialog.png")
        page.keyboard.press("Escape")

        # Clean up: restore builder state (remove the extra hero we added).
        page.goto(f"{BASE}/dashboard/pages/{HOME_PAGE_ID}")
        page.wait_for_selector("[data-module=hero]", timeout=10_000)
        # Drop every block after the first.
        while True:
            blocks = page.locator("[data-module=hero]")
            count = blocks.count()
            if count <= 1:
                break
            # select last
            blocks.nth(count - 1).locator(
                "xpath=ancestor::div[contains(@class,'cursor-pointer')][1]"
            ).click()
            page.wait_for_timeout(300)
            page.click('button[title="Delete block"]')
            page.wait_for_timeout(1_500)
        log("cleanup done")

        browser.close()


if __name__ == "__main__":
    main()

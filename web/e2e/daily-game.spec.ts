import { expect, test } from "@playwright/test";

// Plays one full daily set against the Docker Compose stack (local seed:
// every prompt is answered by "Alex Common" or "Robin Rare"). The number of
// prompts is read from the page, not assumed.
const ANSWERS = ["Alex Common", "Robin Rare"];

test("plays a full daily set and reaches a spoiler-free results screen", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);

  await page.goto("/play");

  // "Stop 01 / 06" tells us how many prompts today's puzzle has.
  const label = page.getByText(/^Stop 01 \/ \d+$/);
  await expect(label).toBeVisible();
  const total = Number((await label.innerText()).split("/")[1].trim());
  expect(total).toBeGreaterThan(0);

  for (let position = 1; position <= total; position++) {
    await expect(
      page.getByText(`Stop ${String(position).padStart(2, "0")} / ${String(total).padStart(2, "0")}`),
    ).toBeVisible();

    await page.getByRole("button", { name: "Start stop" }).click();

    await page.getByLabel("Your answer").fill(ANSWERS[position % ANSWERS.length]);
    await page.getByRole("button", { name: "Submit" }).click();

    await expect(page.getByRole("heading", { name: "Correct" })).toBeVisible();

    const last = position === total;
    await page
      .getByRole("button", { name: last ? "Finish route" : "Next stop" })
      .click();
  }

  // Results screen.
  await expect(page.getByText(/^Route complete · \d{4}-\d{2}-\d{2}$/)).toBeVisible();
  await expect(
    page.getByText(new RegExp(`^${total} of ${total} stops scored`)),
  ).toBeVisible();

  // The headline distance is the sum of the per-stop points shown in the list.
  const stopPoints = await page
    .getByRole("listitem")
    .filter({ hasText: /Stop \d+/ })
    .locator("p", { hasText: /\d+ pts$/ })
    .allInnerTexts();
  expect(stopPoints).toHaveLength(total);
  const distance = stopPoints.reduce((sum, text) => sum + parseInt(text, 10), 0);
  await expect(
    page.getByRole("heading", { level: 1, name: `Distance ${distance}` }),
  ).toBeVisible();

  // Share card: date, distance, one mark per stop, and no answer names.
  const shareText = await page.locator("pre").innerText();
  expect(shareText).toMatch(/^Park the Bus — \d{4}-\d{2}-\d{2}\nDistance: \d+ pts\n\n/);
  expect(shareText.match(/🟢/g)).toHaveLength(total);
  expect(shareText).not.toContain("Alex");
  expect(shareText).not.toContain("Robin");
  expect(shareText).not.toContain("Sample prompt");

  // Copy result puts exactly that text on the clipboard.
  await page.getByRole("button", { name: "Copy result" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  // Windows turns "\n" into "\r\n" on the clipboard, so compare line by line.
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.replace(/\r\n/g, "\n")).toBe(shareText);
});

export async function sampleWater(page) {
  const chart = page.locator("[data-chart]");
  // Sample open water below the release. PNG compression varies by browser.

  const box = await chart.boundingBox();
  const image = await page.screenshot({
    clip: {
      x: box.x + box.width * 0.3,
      y: box.y + box.height * 0.72,
      width: box.width * 0.4,
      height: box.height * 0.1,
    },
  });
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = "data:image/png;base64," + src;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    let teal = 0,
      streaks = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 1] > 64 && data[i + 2] > 90) teal++;
      // The untextured speed ramp never exceeds 131 green. Count bright
      // aqua strokes without including white chart labels.
      if (data[i] < 90 && data[i + 1] > 131 && data[i + 2] > 140) streaks++;
    }
    const pixels = img.width * img.height;
    return { teal: teal / pixels, streaks: streaks / pixels };
  }, image.toString("base64"));
}

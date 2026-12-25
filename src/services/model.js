import { Client, handle_file } from "@gradio/client";
import { config } from "../config.js";

// One shared connection to the Hugging Face Space. It is reset after an error,
// so the next request reconnects (for example after the Space has slept).
let clientPromise = null;

function connect() {
  if (!clientPromise) {
    const options = config.hfToken ? { token: config.hfToken } : {};
    clientPromise = Client.connect(config.hfSpace, options).catch((err) => {
      clientPromise = null;
      throw err;
    });
  }
  return clientPromise;
}

function withTimeout(promise, ms, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function downloadImage(fileData) {
  const url = fileData?.url;
  if (!url) return null;
  const headers = config.hfToken ? { Authorization: `Bearer ${config.hfToken}` } : {};
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Could not download a result image from the model (${res.status}).`);
  return {
    data: Buffer.from(await res.arrayBuffer()),
    contentType: res.headers.get("content-type") || "image/png",
  };
}

/** Wakes the Space up and reports whether the model can be reached. */
export async function modelStatus() {
  try {
    await withTimeout(connect(), 60000, "timeout");
    return { ready: true, space: config.hfSpace };
  } catch (err) {
    return { ready: false, space: config.hfSpace, error: err.message };
  }
}

/**
 * Sends one ear image to the Space's /predict endpoint.
 * The Space returns: [class probabilities, preprocessed image, Grad-CAM, Grad-CAM++, message].
 */
export async function classifyEarImage(buffer, contentType) {
  const run = async () => {
    const app = await connect();
    const blob = new Blob([buffer], { type: contentType });
    const result = await app.predict("/predict", { image: handle_file(blob) });
    const [label, preprocessed, gradcam, gradcampp] = result.data;

    const probabilities = (label?.confidences || [])
      .map((c) => ({ label: c.label, probability: Number(c.confidence) }))
      .sort((a, b) => b.probability - a.probability);
    if (!probabilities.length) throw new Error("The model returned no prediction.");
    const top = probabilities[0];

    const [pre, cam, campp] = await Promise.all([
      downloadImage(preprocessed),
      downloadImage(gradcam),
      downloadImage(gradcampp),
    ]);
    return {
      prediction: {
        label: top.label,
        confidence: top.probability,
        probabilities,
        lowConfidence: top.probability < config.lowConfidence,
      },
      images: { preprocessed: pre, gradcam: cam, gradcampp: campp },
    };
  };

  try {
    return await withTimeout(
      run(),
      config.modelTimeoutMs,
      "The model took too long to answer. If it was asleep it is waking up now: please try again in a minute."
    );
  } catch (err) {
    clientPromise = null;
    throw err;
  }
}

import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    hookTimeout: 180000,
    testTimeout: 60000,
    env: {
      DATABASE_PATH: path.join(process.cwd(), "data", "test.sqlite"),
    },
  },
});

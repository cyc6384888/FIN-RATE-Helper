import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import axios from "axios";
import { format } from "date-fns";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // 1. API: 抓取台銀匯率
  app.get("/api/rates", async (req, res) => {
    try {
      // 台銀當日匯率 CSV 網址
      const botUrl = "https://rate.bot.com.tw/xrt/flcsv/0/day";
      const response = await axios.get(botUrl);
      const csvData = response.data;
      
      const lines = csvData.split("\n");
      const targetCurrencies = ["USD", "HKD", "JPY", "EUR", "CNY"];
      const results: Record<string, any> = {};

      // 解析 CSV
      lines.forEach((line: string) => {
        // 使用正規表達式處理可能帶有引號的 CSV 欄位
        const columns = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
        if (columns.length > 5) {
          const currencyRaw = columns[0].replace(/"/g, "").trim();
          // 台銀 CSV 格式通常為 "美元 (USD)"
          const match = currencyRaw.match(/\(([A-Z]{3})\)/);
          const code = match ? match[1] : currencyRaw;

          if (targetCurrencies.includes(code)) {
            results[code] = {
              currency: code,
              spotBuy: columns[4].replace(/"/g, "").trim(),
              spotSell: columns[5].replace(/"/g, "").trim(), // 您需要的「結匯」匯率
              time: format(new Date(), "yyyy-MM-dd HH:mm:ss")
            };
          }
        }
      });

      res.json({
        success: true,
        data: results,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error("Fetch rates error:", error);
      res.status(500).json({ success: false, error: "無法獲取匯率數據" });
    }
  });

  // 2. Vite 中間件處理開發環境
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

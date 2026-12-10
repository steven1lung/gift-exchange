# 禮物交換爽爽局 — 簡約黑白米色交換禮物網站

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/steven1lung/gift-exchange)

給朋友一起線上許願、隨機抽籤的交換禮物網站。大家填寫預算 **NT$ 1,000 內** 的心願與手動注音提示（例：`藍牙喇叭 → ㄌㄧㄌㄅ`），抽籤後對方**只會看到收禮人名字、注音線索與備註**，把猜禮物的驚喜留到派對現場揭曉！

## 主要功能

- **入口通關密語鎖**：須輸入正確密語（預設 `龍煩好帥`）才可進入網站，前端鎖定畫面與後端 API 雙重驗證。
- **無主辦人管理介面（零爆雷設計）**：網頁上完全沒有後台或「揭曉全部」按鈕，避免任何人誤觸或偷看結果；抽籤與派對揭曉僅透過受 `ADMIN_SECRET` 保護的後端指令觸發，且回傳結果**完全不包含任何配對內容或禮物名稱**。
- **簡約黑白米色風格**：溫潤米紙底色、純白字卡與襯線注音字卡設計，手機與電腦皆流暢操作。
- **免密碼快速參加**：輸入或點選自己的名字即可填寫願望與查詢抽籤結果（開啟籤紙前會二次確認是否為本人，避免誤點看到別人結果）。
- **手動注音提示 ＋ 快選鍵盤**：
  - 即時預覽對方看到的注音字卡樣式。
  - 自動防呆：若不小心在注音欄位輸入中文字，會即時提醒避免破梗。
  - 內建可展開的「注音快選鍵盤」，沒有注音輸入法的裝置也能輕鬆點選。
- **預算上限驗證**：預設 `NT$ 1,000` 上限。
- **無自抽配對**：抽籤採加密隨機錯排演算法（Derangement），數學保證每個人都不會抽到自己。

## 環境變數

| 變數名稱 | 預設值 | 說明 |
| --- | --- | --- |
| `PORT` | `3000` | 伺服器監聽埠號 |
| `ENTRY_PASSWORD` | `龍煩好帥` | 網站入口通關密語 |
| `ADMIN_SECRET` | （部署自動產生） | 觸發抽籤／揭曉／重置用的私密金鑰（透過 `X-Admin-Secret` Header 呼叫 `/api/admin/*`） |
| `DATA_DIR` | `./data` | 活動資料 JSON 儲存目錄（部署時可掛載持久化硬碟 Volume） |

## 線上部署給朋友一起用

1. **Render（一鍵部署）**：直接點擊上方 `Deploy to Render` 按鈕，系統會自動設定 `ENTRY_PASSWORD=龍煩好帥` 與隨機 `ADMIN_SECRET`。
2. **Zeabur**：匯入本 GitHub Repo 即可自動啟動，並設定 `ENTRY_PASSWORD=龍煩好帥`、`ADMIN_SECRET=<自訂密鑰>`；建議掛載 Volume 到 `/app/data` 並設 `DATA_DIR=/app/data`。

## 後端抽籤指令（完全不外洩配對結果）

```bash
# 查看目前狀態與已許願人數（僅回傳名字，不含任何禮物與配對）
curl -H "X-Admin-Secret: $ADMIN_SECRET" https://你的網址/api/admin/status

# 觸發隨機抽籤（僅回傳人數與成功狀態，絕不顯示誰抽到誰）
curl -X POST -H "X-Admin-Secret: $ADMIN_SECRET" https://你的網址/api/admin/draw

# 派對當天公開完整禮物解答總覽
curl -X POST -H "X-Admin-Secret: $ADMIN_SECRET" https://你的網址/api/admin/reveal
```

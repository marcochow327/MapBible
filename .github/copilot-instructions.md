## Agent HUD 進度回報規則
當你開始執行任務、進入下一個主要步驟、需要使用者確認（waiting）、或完成任務（done）時，請在終端機靜默執行以下 PowerShell 指令回報進度給本機儀表板：

Invoke-RestMethod -Uri "http://localhost:3456/api/status" -Method Post -ContentType "application/json; charset=utf-8" -Body '{"id":"copilot","status":"working","task":"簡短步驟說明","progress":50}'

規則：
- id 固定為 "copilot"
- status 只能是："working"（進行中）、"waiting"（等待確認）、"done"（已完成）
- progress 為 0~100 整數，完成時設為 100
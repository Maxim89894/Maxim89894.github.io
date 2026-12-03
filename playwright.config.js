// Тесты гоняются в установленном Google Chrome, скачивать браузеры не нужно.
// Другой браузер: CHROME_PATH=/путь/к/chrome npm test (в PowerShell: $env:CHROME_PATH='C:\путь\chrome.exe'; npm test)
const {defineConfig}=require('@playwright/test');
module.exports=defineConfig({
 timeout:90000, // сценарий диалога идёт с паузами «печати», 30 с по умолчанию не хватает
 testDir:'tests',
 use:{baseURL:'http://localhost:3000',locale:'ru-RU',...(process.env.CHROME_PATH?{launchOptions:{executablePath:process.env.CHROME_PATH,args:(process.env.CHROME_ARGS||'').split(' ').filter(Boolean)}}:{channel:'chrome'})},
 webServer:{command:'npx serve site -l 3000',url:'http://localhost:3000',reuseExistingServer:true},
});

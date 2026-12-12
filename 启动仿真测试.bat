@echo off
chcp 65001 >nul
title 问卷星语音助手 - 本地仿真测试
cd /d "%~dp0"

echo.
echo ============================================
echo   问卷星语音录入助手 - 本地仿真测试
echo ============================================
echo.
echo 先确认：扩展已经在本浏览器里「加载解压缩的扩展」
echo 路径选择： %~dp0
echo.
echo 正在启动本地服务器 http://127.0.0.1:8123 ...
start "" /min cmd /c "python tools\serve.py 8123"
timeout /t 2 >nul

echo 正在打开仿真问卷...
start "" "http://127.0.0.1:8123/wjx-voice/mock/survey.html"
timeout /t 2 >nul
start "" "http://127.0.0.1:8123/wjx-voice/tests/dom-test.html"

echo.
echo 已打开两个页面：
echo   1) 仿真问卷   —— 面板应自动出现在右下角
echo   2) 自动化自测 —— 应显示「19 通过 / 0 失败」
echo.
echo 如果提示找不到 python，请确认已安装 Python 并加入 PATH。
echo 本窗口关闭后后台服务仍在跑；要停止请在任务管理器结束 python.exe。
echo.
pause

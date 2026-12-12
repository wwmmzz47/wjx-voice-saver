@echo off
chcp 65001 >nul
title 扩展文件夹位置
echo.
echo 正在打开扩展所在的文件夹（并选中 manifest.json）...
echo.
echo 这个文件夹的完整路径是：
echo   %~dp0
echo.
echo 加载扩展时，要选到“wjx-voice”这一层，
echo 也就是窗口里能看到 manifest.json 的这个位置，
echo 不是它的上一层，也不是压缩包。
echo.
explorer /select,"%~dp0manifest.json"
timeout /t 8 >nul

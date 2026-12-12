/* 问卷星语音录入助手 · 后台脚本
 * 只做两件事：点扩展图标 / 按快捷键（Alt+Shift+W）时，让当前页的录入面板显示或隐藏。
 */
'use strict';

const CONTENT_FILES = [
  'src/core/text.js',
  'src/core/commands.js',
  'src/core/asr.js',
  'src/core/filler.js',
  'src/content/dock.js',
  'src/content/content.js'
];

async function send(tabId, msg) {
  try {
    return await chrome.tabs.sendMessage(tabId, msg);
  } catch (e) {
    return null;
  }
}

// 页面在安装扩展之前就打开了、或扩展刚更新过时，内容脚本可能还没注入，这里补一次。
async function ensureInjected(tabId) {
  const pong = await send(tabId, { type: 'WJX_PING' });
  if (pong && pong.ok) return pong;

  try {
    await chrome.scripting.insertCSS({
      target: { tabId: tabId },
      files: ['src/content/content.css']
    });
  } catch (e) {
    /* 样式重复注入会报错，忽略 */
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      files: CONTENT_FILES
    });
  } catch (e) {
    return null;
  }
  return await send(tabId, { type: 'WJX_PING' });
}

async function toggleOnTab(tab) {
  if (!tab || !tab.id) return;
  const info = await ensureInjected(tab.id);
  if (!info) return;
  await send(tab.id, { type: 'WJX_TOGGLE_DOCK' });
}

chrome.action.onClicked.addListener(function (tab) {
  toggleOnTab(tab);
});

chrome.commands.onCommand.addListener(async function (cmd) {
  if (cmd !== 'toggle-dock') return;
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tabs && tabs[0]) toggleOnTab(tabs[0]);
});

chrome.runtime.onInstalled.addListener(function () {
  chrome.storage.local.get('wjx_settings').then(function (v) {
    if (!v || !v.wjx_settings) {
      chrome.storage.local.set({
        wjx_settings: {
          ver: 2,
          autoAdvanceChoice: false,
          autoAdvanceText: false,
          textDelay: 3000,
          punctCommands: true,
          noteScale: true,
          tts: false,
          allowSubmit: false,
          lang: 'zh-CN'
        }
      });
    }
  }).catch(function () {});
});

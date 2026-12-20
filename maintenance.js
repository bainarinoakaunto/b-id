/* BAINARI maintenance gate
 * data-service-key で中央ステータスの services[].key を指定します。
 * iroiro と同じく60秒ごとに確認し、取得失敗時は元のページ表示を維持します。
 */
(function () {
  'use strict';

  var scriptElement = document.currentScript;
  var STATUS_API_URL = 'https://script.google.com/macros/s/AKfycbwOJATEtUjlnDH0ufn1ypC4NJwjCtcmFlDanMp5Qwgg2Cc4aY9g8n3Si_oLkUVErP5QaA/exec';
  var TARGET_KEY = scriptElement ? String(scriptElement.getAttribute('data-service-key') || '').trim() : '';
  var CHECK_INTERVAL = 60 * 1000;
  var REQUEST_TIMEOUT = 15000;
  var ORIGINAL_TITLE = document.title;
  var checking = false;
  var maintenanceOverlay = null;

  if (!TARGET_KEY) {
    console.warn('[BAINARI maintenance] data-service-key が指定されていません。');
    return;
  }

  function showMaintenance() {
    if (maintenanceOverlay || !document.body) return;

    maintenanceOverlay = document.createElement('div');
    maintenanceOverlay.id = 'bainari-maintenance-screen';
    maintenanceOverlay.setAttribute('role', 'alert');
    maintenanceOverlay.setAttribute('aria-live', 'assertive');

    Object.assign(maintenanceOverlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483647',
      width: '100%',
      minHeight: '100%',
      overflow: 'auto',
      background: '#f8f8f8',
      color: '#333333',
      textAlign: 'center',
      boxSizing: 'border-box',
      padding: '1px 20px',
      fontFamily: 'Arial, "Noto Sans JP", sans-serif'
    });

    var content = document.createElement('div');
    Object.assign(content.style, {
      maxWidth: '700px',
      margin: '0 auto',
      paddingTop: 'clamp(70px, 18vh, 180px)'
    });

    var heading = document.createElement('h2');
    heading.textContent = 'ただいまメンテナンス中です';
    Object.assign(heading.style, {
      fontSize: '24px',
      fontWeight: 'bold',
      margin: '0 0 18px'
    });

    var message = document.createElement('p');
    message.append(
      '現在、システムメンテナンスを実施しております。',
      document.createElement('br'),
      'ご不便をおかけいたしますが、',
      document.createElement('br'),
      'しばらく経ってから再度アクセスしてください。'
    );
    Object.assign(message.style, {
      fontSize: '16px',
      lineHeight: '1.9',
      margin: '0'
    });

    content.append(heading, message);
    maintenanceOverlay.appendChild(content);
    document.body.appendChild(maintenanceOverlay);
    document.title = 'メンテナンス中';
  }

  function hideMaintenance() {
    if (maintenanceOverlay) {
      maintenanceOverlay.remove();
      maintenanceOverlay = null;
    }
    document.title = ORIGINAL_TITLE;
  }

  async function getStatusData() {
    var controller = new AbortController();
    var timeoutId = setTimeout(function () {
      controller.abort();
    }, REQUEST_TIMEOUT);

    try {
      var url = new URL(STATUS_API_URL);
      url.searchParams.set('_', String(Date.now()));

      var response = await fetch(url.toString(), {
        method: 'GET',
        cache: 'no-store',
        credentials: 'omit',
        mode: 'cors',
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error('ステータスAPIの応答エラー: HTTP ' + response.status);
      }
      return await response.json();
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async function checkStatus() {
    if (checking) return;
    checking = true;

    try {
      var data = await getStatusData();
      if (!data || !Array.isArray(data.services)) {
        throw new Error('APIのJSONに services 配列がありません。');
      }

      var service = data.services.find(function (item) {
        return item && String(item.key).trim() === TARGET_KEY;
      });

      if (!service) {
        console.warn('[BAINARI maintenance] 対象サービスが見つかりません: ' + TARGET_KEY);
        return;
      }

      var status = String(service.status || '').trim();
      if (status === 'メンテナンス中') {
        showMaintenance();
      } else if (status === '稼働中') {
        hideMaintenance();
      }
      // その他の状態・取得エラーでは、現在の表示を変更しません。
    } catch (error) {
      console.warn('[BAINARI maintenance] 稼働状況を確認できませんでした。', error);
    } finally {
      checking = false;
    }
  }

  checkStatus();
  window.setInterval(checkStatus, CHECK_INTERVAL);
})();

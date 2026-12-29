const CHAT_SPACE_NAME = 'spaces/***';
const PROP_KEY_WORK_OUT_TIME = 'PENDING_WORK_OUT_TIME';
const PROP_KEY_WORK_OUT_MESSAGE = 'PENDING_WORK_OUT_MESSAGE';
const PROP_KEY_LAST_PROCESSED_MSG = 'LAST_PROCESSED_WORK_OUT_MSG';

// 「勤務終了します」と自分が送信したら、Googleカレンダーに「勤務終了」情報を送信する関数
function sendWorkOutChatInformation() {
  var workOutTime;
  var message;

  var targetMessage = fetchLatestMyWorkOutMessage_(CHAT_SPACE_NAME);
  Logger.log('targetMessage=' + JSON.stringify(targetMessage));
  if (!targetMessage) {
    return;
  }

  var props = PropertiesService.getScriptProperties();
  var lastProcessed = props.getProperty(PROP_KEY_LAST_PROCESSED_MSG);
  Logger.log('lastProcessed=' + lastProcessed);
  if (lastProcessed === targetMessage.name) {
    return;
  }

  workOutTime = new Date(targetMessage.createTime);
  message = targetMessage.text;

  if (message.indexOf('勤務終了します') === -1) {
    return;
  }

  props.setProperty(PROP_KEY_WORK_OUT_TIME, workOutTime.toISOString());
  props.setProperty(PROP_KEY_WORK_OUT_MESSAGE, '勤務終了');
  props.setProperty(PROP_KEY_LAST_PROCESSED_MSG, targetMessage.name);

  registerCalendarWorkOutTime();
}
// Googleチャットから受け取った勤務終了情報をカレンダーに登録する関数
function registerCalendarWorkOutTime() {
  // 15分単位の良い時間にする(例：10:13 → 10:15)
  var registeredTime;
  var message = '退勤';

  var props = PropertiesService.getScriptProperties();
  var rawTime = props.getProperty(PROP_KEY_WORK_OUT_TIME);
  var sourceDate = rawTime ? new Date(rawTime) : new Date();

  registeredTime = roundUpTo15Minutes(sourceDate);

  var calendar = CalendarApp.getDefaultCalendar();
  var endTime = new Date(registeredTime.getTime() + 15 * 60 * 1000);

  calendar.createEvent(message, registeredTime, endTime, {
    description: props.getProperty(PROP_KEY_WORK_OUT_MESSAGE) || '勤務終了'
  });

  props.deleteProperty(PROP_KEY_WORK_OUT_TIME);
  props.deleteProperty(PROP_KEY_WORK_OUT_MESSAGE);
}

// 指定スペースから「自分の最新メッセージ」を取得する（Chat REST API利用）
function fetchLatestMyWorkOutMessage_(spaceName) {
  var token = ScriptApp.getOAuthToken();
  var url = 'https://chat.googleapis.com/v1/' + encodeURIComponent(spaceName) + '/messages?pageSize=20&orderBy=createTime%20desc';
  // encodeURIComponent だと '/' がエンコードされるため、パス構造を維持する
  url = 'https://chat.googleapis.com/v1/' + spaceName + '/messages?pageSize=20&orderBy=createTime%20desc';

  var response = UrlFetchApp.fetch(url, {
    method: 'get',
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true
  });

  if (response.getResponseCode() !== 200) {
    throw new Error('Chat API error: ' + response.getResponseCode() + ' ' + response.getContentText());
  }

  var data = JSON.parse(response.getContentText());
  var messages = data.messages || [];

  for (var i = 0; i < messages.length; i++) {
    var msg = messages[i];
    var senderType = msg.sender && msg.sender.type;
    var text = msg.text || '';

    // 自分（HUMAN）の送信かつ「勤務終了します」を含む最新メッセージを返す
    if (senderType === 'HUMAN' && text.indexOf('勤務終了します') !== -1) {
      return msg;
    }
  }
  return null;
}

// 指定した日時を15分単位で切り上げる（例: 10:13 → 10:15, 10:15 → 10:15）
function roundUpTo15Minutes(date) {
  var rounded = new Date(date.getTime());
  rounded.setSeconds(0, 0);

  var minutes = rounded.getMinutes();
  var remainder = minutes % 15;
  if (remainder !== 0) {
    rounded.setMinutes(minutes + (15 - remainder));
  }
  return rounded;
}

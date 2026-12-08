const FEEDBACK_HEADERS = ['created_at', 'message', 'photo_url', 'category', 'submission_id'];

function feedbackCellText(value) {
    return /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
}

function doPost(e) {
    let input;
    try {
        input = JSON.parse(e.postData.contents);
    } catch {
        return feedbackResponse(false);
    }

    const properties = PropertiesService.getScriptProperties();
    const token = properties.getProperty('MAPBIBLE_FEEDBACK_TOKEN');
    if (!token || token.length < 32 || input?.token !== token) return feedbackResponse(false, 'invalid_token');

    const row = input.row;
    if (!Array.isArray(row) || row.length !== FEEDBACK_HEADERS.length ||
        !row.every(value => typeof value === 'string') ||
        !/^[a-z0-9_-]{1,128}$/i.test(row[4])) {
        console.error('Invalid feedback row');
        return feedbackResponse(false, 'invalid_row');
    }

    const lock = LockService.getScriptLock();
    let acquired = false;
    try {
        lock.waitLock(10000);
        acquired = true;
        const spreadsheetId = properties.getProperty('FEEDBACK_SPREADSHEET_ID');
        const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName('Feedback');
        if (!sheet) {
            console.error('Feedback sheet is missing');
            return feedbackResponse(false, 'missing_feedback_sheet');
        }

        const lastRow = sheet.getLastRow();
        if (lastRow === 0) {
            sheet.getRange(1, 1, 1, FEEDBACK_HEADERS.length).setValues([FEEDBACK_HEADERS]);
        } else if (sheet.getRange('A1:E1').getValues()[0]
            .some((value, i) => value !== FEEDBACK_HEADERS[i])) {
            console.error('Feedback sheet headers do not match');
            return feedbackResponse(false, 'headers_mismatch');
        }

        if (lastRow > 1 && sheet.getRange(2, 5, lastRow - 1, 1)
            .createTextFinder(row[4]).matchEntireCell(true).matchCase(true).findNext()) {
            return feedbackResponse(true);
        }

        sheet.appendRow(row.map(feedbackCellText));
        return feedbackResponse(true);
    } catch {
        console.error('Feedback write failed; check the spreadsheet ID and permissions');
        return feedbackResponse(false, 'write_failed');
    } finally {
        if (acquired) lock.releaseLock();
    }
}

function feedbackResponse(ok, error = '') {
    return ContentService.createTextOutput(JSON.stringify({ ok, error }))
        .setMimeType(ContentService.MimeType.JSON);
}

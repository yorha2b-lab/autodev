const JSON5 = require('json5')

const parseModelJson = rawContent => {
    if (!rawContent || typeof rawContent !== 'string') {
        throw new Error('Model returned empty content')
    }
    const cleaned = rawContent
        .trim()
        .replace(/^```(?:json5?|js)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim()

    try {
        return JSON5.parse(cleaned)
    } catch {
        const firstObj = cleaned.indexOf('{')
        const firstArr = cleaned.indexOf('[')
        const isObj = firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)
        const start = isObj ? firstObj : firstArr
        const end = isObj ? cleaned.lastIndexOf('}') : cleaned.lastIndexOf(']')
        if (start !== -1 && end > start) {
            return JSON5.parse(cleaned.slice(start, end + 1))
        }
        throw new Error('Invalid JSON response from model')
    }
}

module.exports = ({ yorha, sleep, dialog, openAI }) => {

    const MAX_RETRIES = 2

    return async function askAI({ model, messages, response_format = { type: 'json_object' }, retryCount = 0 }) {
        if (!model) {
            throw new Error('Model name is empty. Check bunker/config.js')
        }

        try {
            const response = await openAI.chat.completions.create({
                model,
                messages,
                top_p: 0.1,
                response_format,
                temperature: 0.01,
            })
            const choice = response.choices?.[0]
            if (choice?.finish_reason === 'length') {
                throw new Error('Model output truncated (finish_reason=length)')
            }
            return parseModelJson(choice?.message?.content)
        } catch (err) {
            const statusCode = err?.status || err?.response?.status

            if (statusCode === 400 && response_format?.type === 'json_schema' && retryCount === 0) {
                return askAI({
                    model,
                    messages,
                    response_format: { type: 'json_object' },
                    retryCount: retryCount + 1,
                })
            }

            if ([401, 402, 403].includes(statusCode)) {
                yorha.commander.report(dialog.bunker.accessDenied, 'red')
                throw new Error(`${dialog.bunker.accessDenied} (${err?.message || statusCode})`)
            }
            if ([400, 404, 413, 422].includes(statusCode)) {
                throw new Error(`API ${statusCode}: ${err?.message || err}`)
            }

            if (retryCount >= MAX_RETRIES) {
                yorha.commander.report(dialog.bunker.linkSevered, 'red')
                throw new Error(`${dialog.bunker.linkSevered} (${err?.message || err})`)
            }

            yorha.commander.report(dialog.bunker.networkInstability(retryCount + 1))
            const delay = statusCode === 429 ? Math.min(5000 * (retryCount + 1), 15000) : Math.min(1000 * Math.pow(2, retryCount), 10000)
            await sleep(delay)

            return askAI({ model, messages, response_format, retryCount: retryCount + 1 })
        }
    }
}
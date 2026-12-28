const stringify = require('json-stringify-pretty-compact')

const cleanCode = str => {
    if (!str) return ''
    return str.replace(/```[a-z]*\n?/gi, '')
        .replace(/```/g, '')
        .replace(/\\"/g, '"')
        .replace(/['"]?_CODE_([\s\S]*?)_CODE_['"]?/g, '$1')
        .replace(/_CODE_/g, '')
        .replace(/"(\w+)":/g, '$1:')
        .replace(/"([^"\\]*(?:\\.[^"\\]*)*)"/g, (_, inner) => `'${inner.replace(/(?<!\\)'/g, "\\'")}'`)
        .replace(/[ \t]+$/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .replace(/^\s+/, '')
        .trim() + '\n'
}

const dehydratePrd = str => {
    if (!str) return ''
    return str.replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/(本功能旨在|为了提升.*?体验|根据.*?业务要求|原则上需由|系统应当支持|请业务方注意).*?[。；\n]/g, '')
        .replace(/(字体大小为.*?|居中显示|背景色为.*?|间距.*?px|左右对齐).*?[。；\n]/g, '')
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 3)
        .join('\n')
        .trim()
}

const extractFields = str => {
    const fieldMap = new Map()
    const stack = []
    let i = 0

    const skipString = quote => {
        i++
        while (i < str.length) {
            if (str[i] === '\\') { i += 2; continue }
            if (str[i] === quote) break
            i++
        }
    }

    while (i < str.length) {
        const ch = str[i]
        if (ch === "'" || ch === '"' || ch === '`') {
            skipString(ch)
        } else if (ch === '/' && str[i + 1] === '/') {
            while (i < str.length && str[i] !== '\n') i++
        } else if (ch === '/' && str[i + 1] === '*') {
            i += 2
            while (i < str.length && !(str[i] === '*' && str[i + 1] === '/')) i++
            i++
        } else if (ch === '{' || ch === '[') {
            stack.push({ type: ch, start: i, children: [] })
        } else if ((ch === '}' || ch === ']') && stack.length > 0) {
            const top = stack[stack.length - 1]
            if ((top.type === '{' && ch === '}') || (top.type === '[' && ch === ']')) {
                stack.pop()
                if (stack.length > 0) {
                    stack[stack.length - 1].children.push([top.start, i + 1])
                }
                if (top.type === '{') {
                    let cleanObj = ''
                    let cursor = top.start
                    for (const [cStart, cEnd] of top.children) {
                        cleanObj += str.slice(cursor, cStart)
                        cursor = cEnd
                    }
                    cleanObj += str.slice(cursor, i + 1)

                    const keyMatch = cleanObj.match(/(?:dataIndex|name)\s*:\s*(?:'([^']*)'|"([^"]*)")/)
                    const key = keyMatch?.[1] ?? keyMatch?.[2]
                    if (key && key !== 'index') {
                        const labelMatch = cleanObj.match(/(?:title|label)\s*:\s*(?:'([^']*)'|"([^"]*)")/)
                        const label = (labelMatch?.[1] ?? labelMatch?.[2] ?? '').trim()
                        if (!fieldMap.has(key) || (!fieldMap.get(key) && label)) {
                            fieldMap.set(key, label)
                        }
                    }
                }
            }
        }
        i++
    }

    return Array.from(fieldMap.entries()).map(([key, label]) => (label ? `${key}(${label})` : key))
}

const dehydrateCode = str => {
    if (!str) return ''
    return str.replace(/\r\n/g, '\n')
        .replace(/^import\s+.*?;\s*$/gm, '')
        .replace(/^import\s+[\s\S]*?from\s+['"].*?['"];?\s*$/gm, '')
        .replace(/style=\{\{[\s\S]*?\}\}/g, '')
        .replace(/className=['"][^'"]*['"]/g, '')
        .replace(/<\/?(Row|Col|Space|Fragment)[^>]*>/g, '')
        .replace(/[ \t]+$/gm, '')
        .replace(/\n{2,}/g, '\n')
        .trim()
}

const wrapCode = code => `_CODE_${code}_CODE_`

const contextStringify = ({ context, indent = 4, maxLength = 200 }) => stringify.default(context, { indent, maxLength })


module.exports = {
    wrapCode,
    cleanCode,
    dehydratePrd,
    extractFields,
    dehydrateCode,
    contextStringify,
}

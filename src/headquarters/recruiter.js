const fs = require('fs')
const path = require('path')

module.exports = dir => {
    if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return {}
    return Object.fromEntries(
        fs.readdirSync(dir, { withFileTypes: true })
            .filter(entry => entry.isFile() && !entry.name.startsWith('.') && entry.name.endsWith('.js'))
            .map(entry => [path.basename(entry.name, '.js'), require(path.join(dir, entry.name))])
    )
}
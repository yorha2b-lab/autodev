const fs = require('fs')
const path = require('path')
const http = require('http')
const { execSync } = require('child_process')

const GARBAGE_NAME_RE = /^(image|img|screen|capture|pic|temp|test|新建|未命名|[\d_-]+$)/i

const isHttpURL = str => {
    try {
        const url = new URL(str)
        return ['http:', 'https:'].includes(url.protocol)
    } catch {
        return false
    }
}

const getConfig = () => {
    const localConfigPath = path.join(process.cwd(), 'bunker', 'config.js') // 项目配置
    const defaultConfigPath = path.resolve(__dirname, '../../config.js') // 默认配置
    let config = require(defaultConfigPath)
    if (fs.existsSync(localConfigPath)) {
        const userConfig = require(localConfigPath)
        config = { ...config, ...userConfig }
    }
    return config
}

const killZombiePort = port => {
    try {
        if (process.platform === 'win32') {
            const out = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf-8' })
            const pids = out.split('\n')
                .map(line => line.trim().split(/\s+/).at(-1))
                .filter(pid => pid && pid !== '0' && pid !== String(process.pid))
            pids.forEach(pid => execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' }))
        } else {
            const out = execSync(`lsof -ti :${port} -sTCP:LISTEN`, { encoding: 'utf-8' })
            const pids = [...new Set(out.split('\n').map(pid => pid.trim()))]
                .filter(pid => /^\d+$/.test(pid) && Number(pid) > 0 && pid !== String(process.pid))
            pids.forEach(pid => {
                try {
                    process.kill(Number(pid), 'SIGKILL')
                } catch (e) { }
            })
        }
    } catch (e) {
        // 杀完了或没占用，直接静默放行
    }
}

const installBunkerToast = () => {
    if (window.__bunkerToast) return
    window.__bunkerToast = (text, color = '#00ffcc') => {
        const toast = document.createElement('div')
        toast.innerText = text
        toast.style.cssText = `
            position: fixed; top: 20px; right: 20px; z-index: 9999999;
            background: rgba(0, 0, 0, 0.85); color: ${color};
            border: 1px solid ${color}; padding: 12px 24px;
            font-size: 15px; font-family: monospace; border-radius: 4px;
            box-shadow: 0 0 15px ${color}80;
            pointer-events: none; transition: opacity 0.4s ease;
        `
        document.body.appendChild(toast)
        setTimeout(() => {
            toast.style.opacity = '0'
            setTimeout(() => toast.remove(), 400)
        }, 1200)
    }
}

const getJsonFingerprint = obj => {
    if (!obj || typeof obj !== 'object') return ''
    return Object.keys(Array.isArray(obj) ? (obj[0] || {}) : obj).sort().join(',')
}

const toSafeId = (raw, fallback) => {
    const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_]/g, '')
    if (!cleaned || /^[0-9]/.test(cleaned)) return fallback
    return cleaned.charAt(0).toLowerCase() + cleaned.slice(1)
}

const derivePageNameFromUrl = rawUrl => {
    try {
        const parsed = new URL(rawUrl)
        let routePath = parsed.hash ? parsed.hash.replace(/^#/, '') : parsed.pathname
        routePath = routePath.split('?')[0].replace(/^\/+|\/+$/g, '')
        if (!routePath) return 'Home'
        const parts = routePath.split(/[/\-_]/).filter(Boolean)
        return parts.at(-1) ?? 'capturedPage'
    } catch {
        return 'capturedPage'
    }
}

const startStaticServer = (dir, port) => {
    const mimeTypes = {
        '.css': 'text/css',
        '.gif': 'image/gif',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.html': 'text/html',
        '.woff2': 'font/woff2',
        '.ico': 'image/x-icon',
        '.svg': 'image/svg+xml',
        '.js': 'text/javascript',
        '.json': 'application/json',
    }
    const server = http.createServer((req, res) => {
        const reqPath = decodeURIComponent(req.url.split('?')[0])
        const filePath = path.join(dir, reqPath === '/' ? 'index.html' : reqPath)
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            const ext = path.extname(filePath).toLowerCase()
            res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' })
            fs.createReadStream(filePath).pipe(res)
        } else {
            res.writeHead(404)
            res.end('Not Found')
        }
    })
    return new Promise(resolve => {
        const tryListen = () => server.listen(port, () => resolve({ server }))
        server.once('error', err => {
            if (err.code === 'EADDRINUSE') {
                killZombiePort(port)
                setTimeout(tryListen, 150)
            }
        })
        tryListen()
    })
}

const collectFiles = (srcDir, destDir) => {
    if (!destDir || !fs.existsSync(srcDir)) return []
    return fs.readdirSync(srcDir, { withFileTypes: true })
        .filter(entry => entry.isFile() && !entry.name.startsWith('.'))
        .map(entry => ({
            from: path.join(srcDir, entry.name),
            to: path.join(destDir, entry.name),
        }))
}

const scanHtmlFiles = (dir, rootDir = dir) => {
    let results = []
    const list = fs.readdirSync(dir)
    for (const file of list) {
        const fullPath = path.join(dir, file)
        const stat = fs.statSync(fullPath)
        if (stat.isDirectory()) {
            // 排除常见的非业务页面文件夹
            if (!['resources', 'plugins', 'images', 'files'].includes(file)) {
                results = results.concat(scanHtmlFiles(fullPath, rootDir))
            }
        } else if (file.endsWith('.html')) {
            if (!['start.html', 'reload.html'].includes(file)) {
                results.push({
                    fullPath,
                    name: path.basename(file, '.html'),
                    relativeUrl: path.relative(rootDir, fullPath).replace(/\\/g, '/'),
                })
            }
        }
    }
    return results
}

const getExistingMenus = (dir = 'src/pages') => {
    const pagesDir = path.join(process.cwd(), dir)
    if (!fs.existsSync(pagesDir)) return []
    return fs.readdirSync(pagesDir).filter(file => fs.statSync(path.join(pagesDir, file)).isDirectory()).map(file => ({ label: file, key: file }))
}

const readModuleFiles = (dir, rootDir = dir) => {
    let files = []
    const list = fs.readdirSync(dir, { withFileTypes: true })
    for (const item of list) {
        if (item.name.startsWith('.')) continue
        const fullPath = path.join(dir, item.name)
        if (item.isDirectory()) {
            if (!['node_modules', '__tests__', 'mock', 'mocks'].includes(item.name)) {
                files = files.concat(readModuleFiles(fullPath, rootDir))
            }
        } else if (/\.(jsx?|tsx?)$/i.test(item.name) && !/\.(test|spec|stories)\.[^.]+$/i.test(item.name)) {
            files.push({
                fullPath,
                name: item.name,
                content: fs.readFileSync(fullPath, 'utf-8'),
                relativeName: path.relative(rootDir, fullPath).replace(/\\/g, '/'),
            })
        }
    }
    return files.sort((a, b) => a.relativeName.localeCompare(b.relativeName))
}

const launchPuppeteer = async (sessionDir, currentBrowser) => {
    const puppeteer = require('puppeteer')
    let isBrowserAlive = false
    if (currentBrowser) {
        try {
            await currentBrowser.pages()
            isBrowserAlive = true
        } catch (e) {
            currentBrowser = null
        }
    }

    if (!isBrowserAlive) {
        ['SingletonLock', 'SingletonSocket', 'SingletonCookie'].forEach(file => {
            try { fs.unlinkSync(path.join(sessionDir, file)) } catch (e) { }
        })

        const launchOptions = {
            headless: false,
            handleSIGINT: false,
            defaultViewport: null,
            userDataDir: sessionDir,
            args: ['--start-maximized']
        }

        try {
            currentBrowser = await puppeteer.launch(launchOptions)
        } catch (err) {
            // 如果缓存里没下到内置 Chromium，自动回退使用本机已安装的 Chrome / Edge
            try {
                currentBrowser = await puppeteer.launch({ ...launchOptions, channel: 'chrome' })
            } catch (chromeErr) {
                currentBrowser = await puppeteer.launch({ ...launchOptions, channel: 'msedge' })
            }
        }
    }
    return currentBrowser
}

const cropSlice = async ({ input, tmpDir, blockId, yStart, yEnd }) => {
    const sharp = require('sharp')
    const meta = await sharp(input).metadata()
    const imgW = meta.width || 1280
    const imgH = meta.height || 800

    const s = Math.max(0, Math.min(0.97, Number(yStart) || 0))
    const e = Math.max(s + 0.03, Math.min(1, Number(yEnd) || 1))
    const padPx = Math.min(Math.round(imgH * 0.03), 24)

    let top = Math.max(0, Math.floor(s * imgH) - padPx)
    const bottom = Math.min(imgH, Math.ceil(e * imgH) + padPx)
    const height = Math.max(Math.min(32, imgH), bottom - top)
    if (top + height > imgH) {
        top = Math.max(0, imgH - height)
    }

    fs.mkdirSync(tmpDir, { recursive: true })
    const outPath = path.join(tmpDir, `${blockId}.png`)

    await sharp(input)
        .extract({ left: 0, top, width: imgW, height })
        .png({ compressionLevel: 1 })
        .toFile(outPath)

    return outPath
}

const designate = async ({ pagesDir, fileName, targetDir, similarity, englishTitle }) => {
    const cleanTitle = englishTitle?.replace(/[^a-zA-Z0-9_-]/g, '')?.trim()
    if (!cleanTitle || cleanTitle.toLowerCase() === fileName.toLowerCase()) {
        return { fileName, targetDir }
    }

    let needRename = GARBAGE_NAME_RE.test(fileName)
    if (!needRename && typeof similarity === 'function') {
        const { rate } = await similarity({ fileName, english: cleanTitle })
        needRename = rate < 0.3
    }

    if (!needRename) return { fileName, targetDir }

    let finalName = cleanTitle
    let finalDir = path.join(process.cwd(), pagesDir, finalName)
    if (fs.existsSync(finalDir)) {
        finalName = `${cleanTitle}_temp`
        finalDir = path.join(process.cwd(), pagesDir, finalName)
    }
    return { fileName: finalName, targetDir: finalDir }
}

const bindBrowserHook = async ({ url, fnName, browser, handler, injectFn, payload = {}, boundKey = '__bunkerHookBound' }) => {

    const attach = async targetPage => {
        if (!targetPage || targetPage[boundKey]) return
        targetPage[boundKey] = true
        try {
            await targetPage.exposeFunction(fnName, (...args) => handler(targetPage, ...args))
            await targetPage.evaluateOnNewDocument(installBunkerToast)
            await targetPage.evaluateOnNewDocument(injectFn, payload)
            await targetPage.evaluate(installBunkerToast).catch(() => { })
            await targetPage.evaluate(injectFn, payload).catch(() => { })
        } catch { }
    }

    const pages = await browser.pages()
    const page = pages.length > 0 ? pages[0] : await browser.newPage()
    await Promise.all(pages.map(attach))
    if (pages.length === 0) await attach(page)

    if (url && page.url() === 'about:blank') {
        await page.goto(url)
    }

    if (!browser[boundKey]) {
        browser[boundKey] = true
        browser.on('targetcreated', async target => {
            if (target.type() === 'page') {
                const newPage = await target.page().catch(() => null)
                if (newPage) attach(newPage)
            }
        })
    }

    return page
}

module.exports = {
    toSafeId,
    cropSlice,
    isHttpURL,
    getConfig,
    designate,
    collectFiles,
    scanHtmlFiles,
    killZombiePort,
    launchPuppeteer,
    readModuleFiles,
    bindBrowserHook,
    getExistingMenus,
    startStaticServer,
    getJsonFingerprint,
    derivePageNameFromUrl,
}
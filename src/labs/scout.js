let scoutBrowser = null
let lastSweptDir = null

module.exports = ({ yorha, dialog, logistics }) => {

    const fs = require('fs')
    const path = require('path')

    const { pod042 } = yorha
    const relayServerPort = 15342
    const { isHttpURL, getConfig, scanHtmlFiles, launchPuppeteer, startStaticServer, derivePageNameFromUrl } = logistics.supporter

    const { remains } = getConfig()
    const missionDir = path.join(process.cwd(), 'bunker', 'mission')
    const sessionDir = path.join(process.cwd(), 'bunker', '.scout_session')

    const swarmSweep = async () => {
        const localDir = path.resolve(remains)
        if (lastSweptDir === localDir) return
        fs.mkdirSync(missionDir, { recursive: true })
        lastSweptDir = localDir
        if (!fs.existsSync(localDir) || !fs.statSync(localDir).isDirectory()) {
            pod042.report(dialog.pod042.relicAccessFailed(localDir), 'red')
            return
        }
        pod042.report(dialog.pod042.swarmScanning(localDir), 'green')
        const htmlPages = scanHtmlFiles(localDir)
        if (!htmlPages.length) {
            pod042.report(dialog.pod042.noAvailablePages, 'yellow')
            return
        }
        pod042.report(dialog.pod042.deployRelayServer(htmlPages.length, relayServerPort), 'cyan')
        const { server } = await startStaticServer(localDir, relayServerPort)
        let browser
        try {
            const puppeteer = require('puppeteer')
            browser = await puppeteer.launch({ headless: 'new', defaultViewport: { width: 1440, height: 900 } })
            const page = await browser.newPage()
            let capturedCount = 0

            for (const item of htmlPages) {
                try {
                    await page.setViewport({ width: 1440, height: 900 })
                    const pageUrl = `http://localhost:${relayServerPort}/${encodeURI(item.relativeUrl)}`
                    await page.goto(pageUrl, { waitUntil: 'networkidle0', timeout: 15000 })
                    await new Promise(r => setTimeout(r, 600))
                    const contentWidth = await page.evaluate(() => {
                        let maxW = 1440
                        document.querySelectorAll('*').forEach(el => {
                            const style = window.getComputedStyle(el)
                            if (['auto', 'scroll'].includes(style.overflowX) || el.scrollWidth > el.clientWidth) {
                                el.style.overflowX = 'visible'
                                el.style.width = 'max-content'
                            }
                            if (el.scrollWidth > maxW) {
                                maxW = el.scrollWidth
                            }
                        })
                        return maxW
                    })
                    await page.setViewport({
                        width: Math.min(contentWidth + 80, 3840),
                        height: 900
                    })
                    await new Promise(r => setTimeout(r, 200))
                    const savePath = path.join(missionDir, `${item.name}.png`)
                    await page.screenshot({ path: savePath, fullPage: true })
                    capturedCount++
                    pod042.report(dialog.pod042.captureProgress(capturedCount, htmlPages.length, item.name), 'green')
                } catch (err) {
                    pod042.report(dialog.pod042.captureFailed(item.name, err), 'yellow')
                }
            }
            pod042.report(dialog.pod042.swarmVictory(capturedCount), 'magenta')
        } finally {
            await browser?.close()
            server?.close()
        }
    }

    const injectContextMenu = ({ capturedToast }) => {
        if (window.__hasScoutListener__) return
        window.__hasScoutListener__ = true
        window.addEventListener('contextmenu', (e) => {
            e.preventDefault()
            if (window.nodeTakeScreenshot) {
                window.nodeTakeScreenshot()
            }
            const toast = document.createElement('div')
            toast.innerText = capturedToast
            toast.style.cssText = `
                            position: fixed; top: 20px; right: 20px; z-index: 999999;
                            background: rgba(0, 0, 0, 0.85); color: #00ffcc;
                            border: 1px solid #00ffcc; padding: 12px 24px;
                            font-size: 15px; font-family: monospace; border-radius: 4px;
                            box-shadow: 0 0 15px rgba(0, 255, 204, 0.5);
                            pointer-events: none; transition: opacity 0.4s ease;
                        `
            document.body.appendChild(toast)
            setTimeout(() => {
                toast.style.opacity = '0'
                setTimeout(() => toast.remove(), 400)
            }, 1200)
        })
    }

    const attachPage = async targetPage => {
        if (!targetPage || targetPage.__bunkerAttached) return
        targetPage.__bunkerAttached = true
        try {
            await targetPage.exposeFunction('nodeTakeScreenshot', async () => {
                fs.mkdirSync(missionDir, { recursive: true })
                const currentUrl = await targetPage.url()
                const pageName = derivePageNameFromUrl(currentUrl)
                const savePath = path.join(missionDir, `${pageName}.png`)
                await targetPage.screenshot({ path: savePath, fullPage: true })
                pod042.report(dialog.pod042.capturedPage(pageName), 'green')
            })
            const payload = { capturedToast: dialog.pod042.capturedToast }
            await targetPage.evaluateOnNewDocument(injectContextMenu, payload)
            await targetPage.evaluate(injectContextMenu, payload).catch(() => { })
        } catch (error) { }
    }

    const onlineInvestigation = async () => {
        pod042.report(dialog.pod042.startScout, 'green')
        scoutBrowser = await launchPuppeteer(sessionDir, scoutBrowser)
        const pages = await scoutBrowser.pages()
        const page = pages.length > 0 ? pages[0] : await scoutBrowser.newPage()
        await Promise.all(pages.map(attachPage))
        if (pages.length === 0) await attachPage(page)

        if (page.url() === 'about:blank') await page.goto(remains)
        if (!scoutBrowser.__bunkerScoutBound) {
            scoutBrowser.__bunkerScoutBound = true
            scoutBrowser.on('targetcreated', async target => {
                if (target.type() === 'page') {
                    const newPage = await target.page().catch(() => null)
                    if (newPage) attachPage(newPage)
                }
            })
        }
        pod042.report(dialog.pod042.scoutReady, 'green')
    }

    const destroy = async () => await scoutBrowser?.close()

    const archeology = () => isHttpURL(remains) ? onlineInvestigation() : swarmSweep()

    archeology()

    return {
        destroy,
        archeology
    }
}
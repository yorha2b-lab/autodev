let scoutBrowser = null
let lastSweptDir = null

module.exports = ({ yorha, dialog, logistics }) => {

    const fs = require('fs')
    const path = require('path')

    const { pod042 } = yorha
    const relayServerPort = 15342
    const { isHttpURL, getConfig, scanHtmlFiles, launchPuppeteer, bindBrowserHook, startStaticServer, derivePageNameFromUrl } = logistics.supporter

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

    const onlineInvestigation = async () => {
        pod042.report(dialog.pod042.startScout, 'green')
        scoutBrowser = await launchPuppeteer(sessionDir, scoutBrowser)
        await bindBrowserHook({
            url: remains,
            browser: scoutBrowser,
            fnName: 'nodeTakeScreenshot',
            boundKey: '__bunkerScoutBound',
            payload: { capturedToast: dialog.pod042.capturedToast },
            handler: async targetPage => {
                fs.mkdirSync(missionDir, { recursive: true })
                const currentUrl = await targetPage.url()
                const pageName = derivePageNameFromUrl(currentUrl)
                const savePath = path.join(missionDir, `${pageName}.png`)
                await targetPage.screenshot({ path: savePath, fullPage: true })
                pod042.report(dialog.pod042.capturedPage(pageName), 'green')
            },
            injectFn: ({ capturedToast }) => {
                if (window.__hasBunkerListener__) return
                window.__hasBunkerListener__ = true
                window.addEventListener('contextmenu', e => {
                    e.preventDefault()
                    window.nodeTakeScreenshot?.()
                    window.__bunkerToast?.(capturedToast, '#00ffcc')
                })
            },
        })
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
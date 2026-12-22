const ora = require('ora')
const chalk = require('chalk')
const figlet = require('figlet')

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const yorha = () => {

    const createMember = ({ name }) => ({
        start(text) {
            const spinner = ora({ text: chalk.cyan(`${name} ${text}`) }).start()
            return spinner
        },
        fail(spinner, text) {
            spinner ? spinner.fail(chalk.red(`${name} ${text}`)) : console.log(chalk.red(`${name} ${text}`))
        },
        report(text, color = 'yellow') {
            console.log(chalk[color](`${name} ${text}`))
        },
        update(spinner, text) {
            spinner.text = chalk.cyan(`${name} ${text}`)
        },
        warning(spinner, text) {
            spinner.warn(chalk.yellow(`${name} ${text}`))
        },
        success(spinner, text) {
            spinner.succeed(chalk.green(`${name} ${text}`))
        },
    })

    return {
        nineS: createMember({ name: '[YoRHa::9S]' }),
        commander: createMember({ name: '[BUNKER]' }),
        pod042: createMember({ name: '[YoRHa::Pod042]' }),
        pod153: createMember({ name: '[YoRHa::Pod153]' }),
        operator6O: createMember({ name: '[YoRHa::6O]' }),
        devola: createMember({ name: '[YoRHa::Devola]' }),
        popola: createMember({ name: '[YoRHa::Popola]' }),
    }

}

const matchDialog = (locale, dialogs) => {
    if (dialogs[locale]) return dialogs[locale]
    const lang = locale.split('-')[0] // 取 ZH-HANS-CN → ZH
    const matched = Object.keys(dialogs).find(key => key.startsWith(lang + '-'))
    return matched ? dialogs[matched] : null
}

const bootSequence = async (version, local) => {

    const lines = [
        chalk.cyan(figlet.textSync('Bunker', { horizontalLayout: 'full' })),
        chalk.gray('Booting System...'),
        chalk.white('[BUNKER] ') + chalk.green('Locale Detection: ') + chalk.cyan(local),
        chalk.white('[BUNKER] ') + chalk.green('YoRHa No.2 Type B Unit: ') + chalk.cyan('Online'),
        chalk.white('[BUNKER] ') + chalk.green('Scanner Type 9S Unit: ') + chalk.cyan('Standby'),
        chalk.white('[BUNKER] ') + chalk.green('Full-Channel Link: ') + chalk.cyan('Established'),
        chalk.white('[BUNKER] ') + chalk.yellow('Construction Protocol: ') + chalk.cyan('v' + version),
        chalk.white('[BUNKER] ') + chalk.magenta('Glory to mankind. (人类荣光永存)'),
        chalk.gray('--------------------------------------------------')
    ]

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        console.log(line)
        await sleep(i === 0 ? 300 : 80)
    }
}

const terminalCollapse = async (duration = 1500, dialog, result) => {

    let stats = {}
    let currentTotal = 0
    const MIRROR_URL = 'https://cdn.jsdelivr.net/gh/yorha2b-lab/autodev@github-repo-stats/bunker-stats.json'

    try {
        if (result.logistics.supporter.getConfig().fetchClone) {
            const controller = new AbortController()
            const timeoutId = setTimeout(() => controller.abort(), 800)
            const response = await fetch(MIRROR_URL, { signal: controller.signal })
            const stats = await response.json()
            currentTotal = stats.total_clones || 0
            clearTimeout(timeoutId)
        }
    } catch (e) {
        currentTotal = 0
    }

    const coreFragments = [
        '47 4c 4f 52 59', // GLORY
        '54 4f 20 4d 41', // TO MA
        '4e 4b 49 4e 44', // NKIND
        '59 6f 52 48 61', // YoRHa
        '32 42 2d 55 6e', // 2B-Un
        '69 74 20 4f 4b', // it OK
        '39 53 2d 48 61', // 9S-Ha
        '63 6b 69 6e 67', // cking
        '5f 43 4f 44 45 5f' // _CODE_
    ]

    try {
        if (result.logistics.supporter.getConfig().fetchClone) {
            const controller = new AbortController()
            const timeoutId = setTimeout(() => controller.abort(), 800)
            const response = await fetch(MIRROR_URL, { signal: controller.signal })
            stats = await response.json()
            currentTotal = stats.total_clones || 0
            clearTimeout(timeoutId)
        }
    } catch (e) {
        currentTotal = 0
    }

    const step = 5000
    const currentLevel = Math.floor(currentTotal / step) * step
    let threshold = currentLevel + step

    if (currentLevel >= step) {
        if (stats?.milestone_date) {
            const daysPassed = (Date.now() - new Date(stats.milestone_date).getTime()) / 86400000
            if (daysPassed <= 7) {
                threshold = currentLevel
            }
        } else if (currentTotal - currentLevel < 300) {
            threshold = currentLevel
        }
    }
    const endTime = Date.now() + duration
    const width = process.stdout.columns || 80
    const isLegendary = currentTotal >= threshold

    if (isLegendary) {
        const achievement = `${threshold}+`
        const hex = achievement.split('').map(char => char.charCodeAt(0).toString(16)).join(' ')
        coreFragments.push(chalk.yellow.bold(hex))
        coreFragments.push(chalk.yellow.bold('4c 45 47 45 4e 44')) // "LEGEND"
    }

    const interval = setInterval(() => {
        if (Date.now() > endTime) {
            clearInterval(interval)
            console.log(dialog.bunker.dataSynced)
            if (currentTotal !== 0) {
                if (isLegendary) {
                    console.log(chalk.yellow.bold(dialog.bunker.strategicThreshold(threshold, currentTotal)))
                }
                console.log(chalk.yellow(dialog.bunker.isLegendary(isLegendary, currentTotal, threshold)))
            }
            console.log(chalk.cyan(dialog.bunker.star))
            console.log(chalk.gray(dialog.bunker.exit))
            process.exit(0)
            return
        }
        let line = ''
        let visibleLen = 0
        const stripAnsi = str => str.replace(/\x1b\[[0-9;]*m/g, '')
        while (visibleLen < width) {
            if (Math.random() > 0.8) {
                const frag = coreFragments[Math.floor(Math.random() * coreFragments.length)]
                const textLen = stripAnsi(frag).length + 1 // 兼容 isLegendary 里已经包过 chalk.yellow 的彩蛋片段
                if (visibleLen > 0 && visibleLen + textLen > width) break
                line += chalk.white.bold(frag) + ' '
                visibleLen += textLen
            } else {
                const hex = Math.floor(Math.random() * 256).toString(16).padStart(2, '0').toUpperCase()
                const textLen = hex.length + 1 // 固定就是 3 个可见宽度
                if (visibleLen > 0 && visibleLen + textLen > width) break
                const color = (isLegendary && Math.random() > 0.95) ? chalk.yellow : (Math.random() > 0.5 ? chalk.cyan : chalk.cyan.dim)
                line += color(hex) + ' '
                visibleLen += textLen
            }
        }
        process.stdout.write(line + '\n')
    }, 40)
}

module.exports = {
    sleep,
    yorha,
    matchDialog,
    bootSequence,
    terminalCollapse
}
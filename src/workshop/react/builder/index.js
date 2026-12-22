module.exports = ({ template, machinist, logistics, headquarters }) => {

    const { wrapCode, cleanCode, contextStringify } = logistics.formatter
    const { needMock, responseSuccess } = logistics.supporter.getConfig()
    const { panelsTpl, chassisTpl, loadoutTpl } = headquarters.designer({ template, logistics })

    const forge = ({ pageConfig }) => {
        const codePresets = {
            money: 'text => moneyRender(text)',
            date: 'text => timeRender({time: text})',
            index: '(_, record, index) => index + 1',
            tag: `text => <Tag color='magenta'>{text}</Tag>`,
            link: `text => <a href='#' target='_blank'>{text}</a>`,
            badge: `text => <Badge status='success' text={text} />`,
            enum: dataIndex => `text => ${dataIndex}Options.find(item => item.value === text)?.label ?? text`,
        }

        const columns = pageConfig.table?.columns ?? pageConfig?.columns ?? []

        const tableDicts = columns?.filter(item => item.type === 'enum')?.map(item => `${item.dataIndex}Options`) ?? []
        const formDicts = pageConfig.formItems?.filter(item => item.type === 'select')?.map(item => `${item.name}Options`) ?? []
        const dictBlocks = Array.from(new Set([...formDicts, ...tableDicts]))

        const formItems = pageConfig.formItems?.map(item => {
            if (item.type === 'text') {
                delete item.type
            }
            return {
                ...item,
                ...(item.type === 'select' ? { options: wrapCode(`${item.name}Options`) } : {})
            }
        })

        const processedColumns = columns?.map(col => {
            if (['image'].includes(col.type)) {
                return { ...col, renderAction: true }
            }
            if (col.type && codePresets[col.type]) {
                const renderCode = typeof codePresets[col.type] === 'function' ? codePresets[col.type](col.dataIndex) : codePresets[col.type]
                return { ...col, render: wrapCode(renderCode) }
            }
            return col
        })

        return { formItems, dictBlocks, processedColumns }
    }

    const uplink = ({ bodyCode, resourceExports = [], componentExports = [] }) => {
        const hooksLib = ['useTableQuery']
        const utilsLib = ['cleanData', 'timeRender', 'moneyRender', 'formatQuery']
        const reactLib = ['useRef', 'useMemo', 'useState', 'useEffect', 'useContext']
        const componentsLib = ['MyForm', 'MyTable', 'MyImage', 'MyModalForm', 'MySearchForm', 'MyModalTable', 'MyDescription']
        const antdLib = ['Tag', 'Card', 'Tabs', 'Form', 'Badge', 'Space', 'Modal', 'Alert', 'Image', 'Table', 'Input', 'Select', 'Button']

        const matchUsed = list => list.filter(name => new RegExp(`\\b${name}\\b`).test(bodyCode))

        const usedAntd = matchUsed(antdLib)
        const usedReact = matchUsed(reactLib)
        const usedHooks = matchUsed(hooksLib)
        const usedUtils = matchUsed(utilsLib)
        const usedComps = matchUsed(componentsLib)

        return [
            usedAntd.length && `import { ${usedAntd.join(', ')} } from 'antd'`,
            usedReact.length && `import { ${usedReact.join(', ')} } from 'react'`,
            ...usedHooks.map(hook => `import { ${hook} } from '../../hooks/${hook}'`),
            ...usedComps.map(comp => `import { ${comp} } from '../../components/${comp}'`),
            /\brequest\b/.test(bodyCode) && `import { request } from '../../utils/request'`,
            usedUtils.length && `import { ${usedUtils.join(', ')} } from '../../utils/utils'`,
            /\bGlobalContext\b/.test(bodyCode) && `import { GlobalContext } from '../../layouts'`,
            resourceExports.length > 0 && `import { ${resourceExports.join(', ')} } from './resource'`,
            componentExports.length > 0 && `import { ${componentExports.join(', ')} } from './components'`,
        ].filter(Boolean).sort((a, b) => a.length - b.length).join('\n')
    }

    const adapters = Object.fromEntries(
        Object.entries(machinist).filter(([m, _]) => m !== 'index')
            .map(([m, adapter]) => [
                m,
                adapter({ forge, needMock, wrapCode, panelsTpl, loadoutTpl, responseSuccess, contextStringify })
            ])
    )

    const getAdapter = unit => {
        const adapter = adapters[unit]
        if (!adapter) throw new Error(`Unsupported builder unit: ${unit}`)
        return adapter
    }

    const loadout = ({ unit = 'striker', ...args }) => {
        const bodyCode = cleanCode(getAdapter(unit).buildLoadout(args))
        const importsStr = uplink({ bodyCode })
        return cleanCode(importsStr ? `${importsStr}\n\n${bodyCode}` : bodyCode)
    }

    const chassis = ({ unit = 'striker', ...args }) => {
        const { viewData, resourceExports = [], componentExports = [] } = getAdapter(unit).buildChassis(args)
        const bodyCode = chassisTpl(viewData)
        const importsStr = uplink({ bodyCode, resourceExports, componentExports })
        return cleanCode(`${importsStr}\n\n${bodyCode}`)
    }

    const components = ({ unit = 'weaver', ...args }) => {
        const { bodyCode, resourceExports = [] } = getAdapter(unit).buildComponents(args)
        const importsStr = uplink({ bodyCode, resourceExports })
        return cleanCode(importsStr ? `${importsStr}\n\n${bodyCode}` : bodyCode)
    }

    return { forge, chassis, loadout, components }
}
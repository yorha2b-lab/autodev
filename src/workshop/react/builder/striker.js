module.exports = ({ forge, needMock, wrapCode, loadoutTpl, responseSuccess, contextStringify }) => {

    const buildLoadout = ({ pageConfig }) => {
        const { formItems, processedColumns, dictBlocks } = forge({ pageConfig })

        const hasTabs = pageConfig.tabs?.length > 0
        const hasFormItems = pageConfig.formItems?.length > 0
        const tabKeys = pageConfig.tabs?.map(tab => tab.key).sort((a, b) => a.length - b.length) ?? []
        const optionDict = pageConfig.optionList?.reduce((acc, item) => ({ ...acc, [item.name]: item.options }), {})

        const columnsData = processedColumns
            .filter(item => !['操作', 'operation'].includes(item.title?.toLowerCase()))
            ?.map(item => {
                const next = { ...item }
                delete next.type
                return next
            })

        return loadoutTpl({
            hasTabs,
            columnsData,
            hasFormItems,
            tabs: pageConfig.tabs,
            dictBlocks: dictBlocks.map(item => ({ name: item, data: optionDict?.[item] ?? [] })).sort((a, b) => a.name.length - b.name.length),
            tabColumns: contextStringify({ context: Object.fromEntries(tabKeys.map(tab => [tab, wrapCode('commonColumns')])), maxLength: 100 }),
            formItemsData: !hasTabs
                ? `export const formItems = ${contextStringify({ context: formItems, maxLength: 120 })}`
                : `const searchItems = ${contextStringify({ context: formItems, maxLength: 120 })}\n\nexport const formItems = ${contextStringify({ context: Object.fromEntries(tabKeys.map(tab => [tab, wrapCode('searchItems')])), maxLength: 100 })}`,
        })
    }

    const buildChassis = ({ fileName, pageConfig, pageStruct }) => {
        const hasTabs = pageConfig.tabs?.length > 0
        const hasPagination = pageConfig.table?.pagination
        const hasFormItems = pageConfig.formItems?.length > 0
        const hasOperate = pageConfig.table?.operation?.length > 0
        const hasImageColumn = pageConfig.table?.columns?.some(item => item.type === 'image')
        const functionButtons = pageConfig.functionButton?.filter(item => !['查询', '重置', 'query', 'search', 'reset'].includes(item.btn.toLowerCase().replaceAll(' ', ''))) || []

        let columnsValue = hasTabs ? 'columns[activeKey]' : 'columns'
        if (hasOperate) {
            columnsValue = `${columnsValue}.concat(operate)`
        }

        const imgAction = Object.fromEntries(
            pageConfig.table?.columns
                ?.filter(item => item.type === 'image')
                ?.map(item => [item.dataIndex, wrapCode(`(_, record) => <a onClick={() => showImg(record, '${item.dataIndex}')}>查看图片</a>`)]) ?? []
        )

        const viewData = {
            hasTabs,
            columnsValue,
            hasFormItems,
            hasPagination,
            hasImageColumn,
            functionButtons,
            responseSuccess,
            tabs: pageConfig.tabs,
            needRenderAction: hasImageColumn,
            hasExpandable: pageConfig.table?.expandable,
            staticInfoText: pageConfig.staticInfo?.text,
            hasRowSelection: pageConfig.table?.rowSelection,
            formItems: hasFormItems ? (hasTabs ? 'formItems[activeKey]' : 'formItems') : '[]',
            renderTree: pageConfig.renderTree.map(item => typeof item === 'string' ? { mold: item } : item),
            operations: pageConfig.table?.operation?.sort((a, b) => a.action.length - b.action.length) || [],
            renderAction: `{${contextStringify({ context: imgAction, maxLength: 120 })}}`.replace(/\n/g, '\n    '),
            initParams: `{ ${hasTabs ? 'type: activeKey,' : ''}${hasPagination ? 'pageNo: 1 , pageSize: 10' : ''}}`,
            uri: `request('/api/${needMock ? fileName : 'BUNKER_API_ANCHOR_pages'}', { method: 'POST', body: params })`,
            pageStruct: pageStruct || ['stateBlock', 'hookBlock', 'handleBlock', hasOperate ? 'operateBlock' : '', 'strikerBlock'].filter(Boolean),
        }

        const resourceExports = [hasTabs && 'tabs', hasFormItems && 'formItems', 'modalItems', 'tableColumns'].filter(Boolean)

        return { viewData, resourceExports }
    }

    return { buildLoadout, buildChassis }
}
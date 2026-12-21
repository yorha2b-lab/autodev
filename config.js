module.exports = {

    hbsDir: '',  // 自定义模板目录；如果为空，将使用内置模板；自定义模板需要在hbsdir目录创建自己的striker.loadout.hbs文件
    useDemo: true,
    needMock: false,
    fetchClone: true, //默认拉取克隆数彩蛋
    enableAutoAlignment: false,

    textModel: 'qwen-turbo',
    visionModel: 'qwen3.7-plus',

    hooksDir: 'src/hooks',
    pagesDir: 'src/pages',
    utilsDir: 'src/utils',
    componentsDir: 'src/components',

    prdDoc: '', // 指向公司的 PRD 文档 地址
    apiDoc: '', // 指向公司的 Swagger JSON 地址
    remains: '', //线上链接或者本地路径
    proxyTarget: '', // 代理目标
    responseSuccess: `response?.code === 200`,

}
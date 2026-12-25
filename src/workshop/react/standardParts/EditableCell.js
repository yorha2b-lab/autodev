import dayjs from 'dayjs'
import { Form } from 'antd'
import { formNode } from './formNode'
import { TableContext } from './MyTable'
import { SortableElement } from 'react-sortable-hoc'
import { useRef, useState, useEffect, useContext, createContext } from 'react'

const EditableContext = createContext(null)

const SortableItem = SortableElement((props) => <tr {...props} />)

export const EditableRow = ({ index, record, columns, draggable, ...props }) => {

    const [form] = Form.useForm()
    const { rowKey = 'id', tableFormRef } = useContext(TableContext)

    useEffect(() => {
        if (record) {
            const extra = {}
            columns.forEach(col => {
                if (col.dataIndex in record && col.mode) {
                    const val = record[col.dataIndex]
                    extra[col.dataIndex] = Array.isArray(val) ? val : (val ? val.toString().split(',').filter(Boolean) : [])
                }
                if (col.dataIndex in record && col.editType?.includes('date')) {
                    const val = record[col.dataIndex]
                    extra[col.dataIndex] = val ? (Array.isArray(val) ? val.map(v => dayjs(v)) : dayjs(val)) : null
                }
            })
            form.setFieldsValue({ ...record, ...extra })
        }
        const key = record?.[rowKey]
        if (key !== undefined && tableFormRef) {
            if (!(tableFormRef.current instanceof Map)) {
                tableFormRef.current = new Map()
            }
            tableFormRef.current.set(key, form)
            return () => tableFormRef.current?.delete(key)
        }
    }, [form, columns, record, rowKey, tableFormRef])

    return (
        <Form form={form} component={false} onValuesChange={(changedValue, allValue) => props?.onValuesChange?.({ changedValue, allValue, record, form })}>
            <EditableContext.Provider value={form}>
                {draggable ? <SortableItem index={index} {...props} /> : <tr {...props} />}
            </EditableContext.Provider>
        </Form>
    )
}

export const EditableCell = ({ mode, title, record, rowKey, editMode, editable, disabled, children, dataIndex, editingKey, dependencies, placeholder, handleSave, defaultEdit, editRender, rules = [], options = [], editType = 'text', colProps = {}, uploadProps = {}, ...restProps }) => {

    const isCheck = editType === 'checkbox'
    const isDate = editType?.includes('date')
    const editingKeyRef = useRef(editingKey)
    const isEnterSave = ['text', 'number', 'password'].includes(editType)

    const inputRef = useRef(null)
    const form = useContext(EditableContext)
    const [editing, setEditing] = useState(false)

    useEffect(() => {
        if (editing) {
            if (inputRef.current && typeof inputRef.current.focus === 'function') {
                inputRef.current.focus()
            }
        }
    }, [editing])

    useEffect(() => {
        if (editingKeyRef.current !== editingKey) {
            editingKeyRef.current = editingKey
            inputRef.current?.blur()
        }
    }, [editingKey])

    const toggleEdit = () => {
        setEditing(prev => !prev)
        let val = record[dataIndex]
        if (mode) {
            val = Array.isArray(val) ? val : (val ? val.toString().split(',').filter(Boolean) : [])
        } else if (isDate && val) {
            val = Array.isArray(val) ? val.map(v => dayjs(v)) : dayjs(val)
        }
        form.setFieldsValue({ [dataIndex]: val })
    }

    const save = async (shouldClose = true) => {
        try {
            const values = await form.validateFields([dataIndex])
            if (mode) {
                values[dataIndex] = Array.isArray(values[dataIndex]) ? values[dataIndex].join(',') : ''
            }
            if (editType?.includes('date') && values[dataIndex]) {
                values[dataIndex] = Array.isArray(values[dataIndex]) ? values[dataIndex].map(v => v.valueOf()) : values[dataIndex].valueOf()
            }
            if (shouldClose && !defaultEdit && editMode === 'cellEdit') {
                toggleEdit()
            }
            handleSave({ ...record, ...values })
        } catch (errInfo) {
            console.log('保存失败:', errInfo)
        }
    }

    const formProps = { rules, dependencies, name: dataIndex, style: { margin: 0 } }
    const commonProps = { disabled, onBlur: save, placeholder: placeholder ?? title }

    const itemConfig = {
        mode,
        options,
        uploadProps,
        name: dataIndex,
        readOnly: disabled,
        placeholder: placeholder ?? title,
        ...(mode ? { onChange: () => save(false) } : {}),
        type: editType === 'text' ? 'default' : editType,
        props: {
            ...colProps,
            ...(isCheck ? {} : { ref: inputRef }),
            ...(isEnterSave ? { onPressEnter: save } : {}),
            ...(isDate
                ? { onOpenChange: open => !open && save() }
                : isCheck
                    ? (options.length === 1 ? { onChange: save } : {})
                    : { onBlur: save }),
        },
    }

    const renderInput = () => {
        if (editType === 'custom') {
            return (
                <Form.Item style={formProps.style}>
                    {editRender({ form, record, save, dataIndex, disabled, toggleEdit, commonProps })}
                </Form.Item>
            )
        }

        const node = formNode({ item: itemConfig, form })

        if (isCheck) {
            return (
                <div tabIndex={-1} onBlur={e => {
                    if (!e.currentTarget.contains(e.relatedTarget)) {
                        save()
                    }
                }}>
                    <Form.Item {...formProps}>{node}</Form.Item>
                </div>
            )
        }

        return <Form.Item {...formProps}>{node}</Form.Item>
    }

    return (
        <td {...restProps}>
            {editable ? (
                editing || defaultEdit || record[rowKey] === editingKey ?
                    renderInput() :
                    <div {...(editMode === 'cellEdit' ? { onClick: toggleEdit, className: 'editable-cell-value-wrap' } : {})} style={{ paddingRight: 24, minHeight: 32, cursor: 'pointer' }}>{children}</div>
            ) : (children)}
        </td>
    )
}
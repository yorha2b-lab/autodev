import { TableContext } from './MyTable'
import { SortableElement } from 'react-sortable-hoc'
import { Form, Input, InputNumber, Select, Checkbox, TreeSelect } from 'antd'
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
                    extra[col.dataIndex] = record[col.dataIndex]?.toString()?.split(',') || []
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

export const EditableCell = ({ mode, title, record, rowKey, editMode, editable, disabled, children, dataIndex, editingKey, dependencies, placeholder, handleSave, defaultEdit, editRender, rules = [], options = [], editType = 'text', ...restProps }) => {

    const inputRef = useRef(null)
    const editingKeyRef = useRef(editingKey)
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
        form.setFieldsValue({ [dataIndex]: mode ? record[dataIndex]?.toString()?.split(',') || [] : record[dataIndex] })
    }

    const save = async () => {
        try {
            const values = await form.validateFields([dataIndex])
            if (mode) {
                values[dataIndex] = values[dataIndex]?.join(',')
            }
            if (!defaultEdit && editMode === 'cellEdit') {
                toggleEdit()
            }
            handleSave({ ...record, ...values })
        } catch (errInfo) {
            console.log('保存失败:', errInfo)
        }
    }

    let inputNode

    const formProps = {
        rules,
        dependencies,
        name: dataIndex,
        style: { margin: 0 },
    }

    const commonProps = {
        onBlur: save,
        disabled: disabled,
        placeholder: placeholder ?? title,
    }

    switch (editType) {
        case 'number':
            inputNode = <InputNumber ref={inputRef} onPressEnter={save} {...commonProps} />
            break
        case 'select':
            inputNode = <Select ref={inputRef} mode={mode} options={options} {...commonProps} />
            break;
        case 'treeSelect':
            inputNode = <TreeSelect ref={inputRef} treeData={options} {...commonProps} />
            break;
        case 'custom':
            inputNode = editRender({ form, record, save, dataIndex, disabled, toggleEdit, commonProps })
            break
        case 'checkbox':
            inputNode = (
                <div tabIndex={-1} onBlur={e => {
                    if (!e.currentTarget.contains(e.relatedTarget)) {
                        save()
                    }
                }}>
                    <Form.Item {...formProps}>
                        <Checkbox.Group ref={inputRef} options={options} disabled={disabled} {...(options.length === 1 ? { onChange: save } : {})} />
                    </Form.Item>
                </div>
            )
            break;
        default:
            inputNode = <Input ref={inputRef} onPressEnter={save} {...commonProps} />
    }

    return (
        <td {...restProps}>
            {editable ? (
                editing || defaultEdit || record[rowKey] === editingKey ?
                    <Form.Item {...(['custom', 'checkbox'].includes(editType) ? { style: formProps.style } : formProps)}>{inputNode}</Form.Item> :
                    <div {...(editMode === 'cellEdit' ? { onClick: toggleEdit, className: 'editable-cell-value-wrap' } : {})} style={{ paddingRight: 24, minHeight: 32, cursor: 'pointer' }}>{children}</div>
            ) : (children)}
        </td>
    )
}
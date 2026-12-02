'use client';

import { useState } from 'react';
import { LuRefreshCw } from 'react-icons/lu';

import {
    ActionDropdownMenu,
    Button,
    ConfirmDialog,
    Flex,
    IconButtonTooltip,
    InfoIconButtonTooltip,
    Text,
    WarningIconButtonTooltip,
    useOrcestrUiLocale,
    type ActionMenuItem,
} from '../index.js';
import { UiExampleSection } from './UiExampleSection.js';

export function ActionPatternsSection() {
    const { locale } = useOrcestrUiLocale();
    const ru = locale === 'ru';
    const [result, setResult] = useState('');
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [confirmTone, setConfirmTone] = useState<'neutral' | 'danger'>('neutral');
    const [loading, setLoading] = useState(false);
    const openConfirm = (tone: 'neutral' | 'danger') => {
        setConfirmTone(tone);
        setConfirmOpen(true);
    };
    const items: ActionMenuItem[] = [
        { key: 'open', label: ru ? 'Открыть' : 'Open', onSelect: () => setResult(ru ? 'Открыто' : 'Opened') },
        {
            key: 'export',
            label: ru ? 'Экспорт' : 'Export',
            children: [
                { key: 'pdf', label: 'PDF', onSelect: () => setResult('PDF') },
                {
                    key: 'table',
                    label: ru ? 'Табличный формат' : 'Table format',
                    children: [
                        { key: 'xlsx', label: 'XLSX', onSelect: () => setResult('XLSX') },
                        { key: 'csv', label: 'CSV', onSelect: () => setResult('CSV') },
                    ],
                },
            ],
        },
        {
            key: 'delete',
            label: ru ? 'Удалить черновик' : 'Delete draft',
            tone: 'danger',
            separatorBefore: true,
            onSelect: () => openConfirm('danger'),
        },
    ];

    const submit = async () => {
        setLoading(true);
        await new Promise((resolve) => setTimeout(resolve, 450));
        setResult(confirmTone === 'danger'
            ? (ru ? 'Черновик удалён' : 'Draft deleted')
            : (ru ? 'Подтверждено' : 'Confirmed'));
        setLoading(false);
        setConfirmOpen(false);
    };

    return (
        <UiExampleSection
            id="action-patterns-example"
            title={ru ? 'Меню действий и подсказки' : 'Action menus and tooltips'}
        >
            <Flex col g={3}>
                <Flex a="c" g={2} wrap>
                    <Flex a="c" g={1}>
                        <ActionDropdownMenu items={items} ariaLabel={ru ? 'Горизонтальное меню действий' : 'Horizontal action menu'} />
                        <Text>{ru ? 'Горизонтальное троеточие' : 'Horizontal ellipsis'}</Text>
                    </Flex>
                    <Flex a="c" g={1}>
                        <ActionDropdownMenu items={items} orientation="vertical"
                            ariaLabel={ru ? 'Вертикальное меню действий' : 'Vertical action menu'} />
                        <Text>{ru ? 'Вертикальное троеточие' : 'Vertical ellipsis'}</Text>
                    </Flex>
                    <Text tone="muted">{ru ? 'Экспорт → Табличный формат' : 'Export → Table format'}</Text>
                </Flex>
                <Flex a="c" g={2} wrap>
                    <InfoIconButtonTooltip content={ru ? 'Формат можно выбрать при экспорте.' : 'Choose a format when exporting.'} />
                    <WarningIconButtonTooltip content={ru ? 'В черновике не заполнены обязательные поля.' : 'Required fields are missing in the draft.'} />
                    <IconButtonTooltip
                        ariaLabel={ru ? 'Обновить пример' : 'Refresh example'}
                        content={ru ? 'Обновить пример' : 'Refresh example'}
                        icon={<LuRefreshCw size={16} />}
                        onClick={() => setResult(ru ? 'Пример обновлён' : 'Example refreshed')}
                    />
                </Flex>
                <Flex a="c" g={2} wrap>
                    <Button v="soft" onClick={() => openConfirm('neutral')}>
                        {ru ? 'Обычное подтверждение' : 'Standard confirmation'}
                    </Button>
                    <Button v="soft" tone="danger" onClick={() => openConfirm('danger')}>
                        {ru ? 'Подтвердить удаление' : 'Confirm deletion'}
                    </Button>
                    <Text role="status" tone="muted">{result}</Text>
                </Flex>
            </Flex>
            <ConfirmDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                title={confirmTone === 'danger'
                    ? (ru ? 'Удалить черновик?' : 'Delete draft?')
                    : (ru ? 'Подтвердить действие?' : 'Confirm action?')}
                confirmLabel={confirmTone === 'danger'
                    ? (ru ? 'Удалить' : 'Delete')
                    : (ru ? 'Подтвердить' : 'Confirm')}
                cancelLabel={ru ? 'Отмена' : 'Cancel'}
                tone={confirmTone}
                loading={loading}
                onConfirm={() => void submit()}
            />
        </UiExampleSection>
    );
}

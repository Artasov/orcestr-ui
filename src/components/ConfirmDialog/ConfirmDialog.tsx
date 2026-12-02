'use client';

import { Children, type ReactNode } from 'react';
import { LuX } from 'react-icons/lu';

import { useOrcestrUiLocale } from '../../locale/LocaleProvider.js';
import type { Tone } from '../../theme/systemProps.js';
import { Button, type ButtonVariant } from '../Button/Button.js';
import { Flex } from '../Flex/Flex.js';
import { IconButton } from '../IconButton/IconButton.js';
import { Modal, type ModalProps } from '../Modal/Modal.js';
import { Text } from '../Text/Text.js';

export type ConfirmDialogTone = Tone;

export type ConfirmDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title?: ReactNode;
    description?: ReactNode;
    message?: ReactNode;
    children?: ReactNode;
    confirmLabel?: ReactNode;
    cancelLabel?: ReactNode;
    cancelVariant?: ButtonVariant;
    tone?: ConfirmDialogTone;
    loading?: boolean;
    confirmDisabled?: boolean;
    cancelDisabled?: boolean;
    closeOnOverlayClick?: boolean;
    showClose?: boolean;
    maxWidth?: ModalProps['maxWidth'];
    testId?: string;
    onConfirm: () => void;
    onCancel?: () => void;
};

export function ConfirmDialog({
    open,
    onOpenChange,
    title,
    description,
    message,
    children,
    confirmLabel,
    cancelLabel,
    cancelVariant = 'surface',
    tone = 'neutral',
    loading = false,
    confirmDisabled = false,
    cancelDisabled = false,
    closeOnOverlayClick,
    showClose = true,
    maxWidth = 420,
    testId,
    onConfirm,
    onCancel,
}: ConfirmDialogProps) {
    const { copy } = useOrcestrUiLocale();
    const actualCancelLabel = cancelLabel ?? copy.common.close;
    const actualConfirmLabel = confirmLabel ?? copy.common.save;
    const canClose = !loading && !cancelDisabled;
    const hasHeader = Boolean(title || description);
    const hasCloseButton = hasHeader && showClose;

    const cancel = () => {
        if (!canClose) return;
        onCancel?.();
        onOpenChange(false);
    };

    return (
        <Modal
            open={open}
            onOpenChange={(nextOpen) => {
                if (nextOpen) {
                    onOpenChange(true);
                    return;
                }
                cancel();
            }}
            maxWidth={maxWidth}
            contentClassName="oui-confirm-dialog"
            closeOnOverlayClick={closeOnOverlayClick ?? canClose}
            testId={testId}
        >
            {hasHeader ? (
                <Modal.Header>
                    <div className="oui-modal-title-wrap">
                        {title ? <h2 className="oui-modal-title">{title}</h2> : null}
                        {description ? (
                            <p className="oui-modal-description">{description}</p>
                        ) : null}
                    </div>
                    {hasCloseButton ? <IconButton
                        v="ghost"
                        icon={<LuX size={18} />}
                        aria-label={copy.common.close}
                        disabled={!canClose}
                        onClick={cancel}
                    /> : null}
                </Modal.Header>
            ) : null}
            {message || Children.toArray(children).length > 0 ? <Modal.Body>
                {message ? (
                    <Text as="p" tone="muted" lh={1.5}>
                        {message}
                    </Text>
                ) : null}
                {children}
            </Modal.Body> : null}
            <Modal.Footer>
                <Flex g={2} j="e" w="100%">
                    {!hasCloseButton ? (
                        <Button
                            v={cancelVariant}
                            onClick={cancel}
                            disabled={!canClose}
                            testId={testId ? `${testId}-cancel` : undefined}
                        >
                            {actualCancelLabel}
                        </Button>
                    ) : null}
                    <Button
                        tone={tone}
                        loading={loading}
                        disabled={confirmDisabled}
                        onClick={onConfirm}
                        testId={testId ? `${testId}-confirm` : undefined}
                    >
                        {actualConfirmLabel}
                    </Button>
                </Flex>
            </Modal.Footer>
        </Modal>
    );
}

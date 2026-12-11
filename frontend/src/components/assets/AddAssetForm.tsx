// frontend/src/components/assets/AddAssetForm.tsx
import React from 'react';
import type { Asset } from '../../types';
import EditAssetForm from './EditAssetForm';

interface AddAssetFormProps {
  onSubmit: (data: Omit<Asset, 'id' | 'created_at' | 'updated_at'>) => Promise<void>;
  onClose: () => void;
}

/**
 * Тонкая обёртка над универсальной формой актива (режим создания).
 *
 * Раньше AddAssetForm был почти полной копией EditAssetForm (~1000 строк дублирования).
 * Теперь вся логика живёт в EditAssetForm, который работает и в режиме создания,
 * и в режиме редактирования (при отсутствии `existingAsset`).
 */
const AddAssetForm: React.FC<AddAssetFormProps> = ({ onSubmit, onClose }) => {
  const handleSubmit = async (data: Asset) => {
    // В режиме создания id и временные метки на сервер не отправляем
    const rest = { ...data } as Record<string, unknown>;
    delete rest.id;
    delete rest.created_at;
    delete rest.updated_at;
    await onSubmit(rest as Omit<Asset, 'id' | 'created_at' | 'updated_at'>);
  };

  return <EditAssetForm onSubmit={handleSubmit} onClose={onClose} />;
};

export default AddAssetForm;

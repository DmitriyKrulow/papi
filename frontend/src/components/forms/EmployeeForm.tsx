import React from 'react';
import { useForm, SubmitHandler, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';

interface EmployeeFormProps {
  onSubmit: (data: EmployeeFormData) => void;
  defaultValue?: EmployeeFormData;
  loading?: boolean;
}

const employeeSchema = z.object({
  department_id: z.number().int().positive({ message: 'Выберите подразделение' }),
  user_id: z.number().int().positive({ message: 'Выберите пользователя' }),
  first_name: z.string().min(1, 'Обязательное поле').max(100, 'Максимум 100 символов'),
  last_name: z.string().min(1, 'Обязательное поле').max(100, 'Максимум 100 символов'),
  middle_name: z.string().max(100, 'Максимум 100 символов').optional(),
  phone: z.string().max(50, 'Максимум 50 символов').optional(),
  email: z.string().email('Некорректный email').optional(),
  position: z.string().max(255, 'Максимум 255 символов').optional(),
  position_code: z.string().max(50, 'Максимум 50 символов').optional(),
  employee_number: z.string().max(50, 'Максимум 50 символов').optional(),
  max_user_id: z.string().max(100, 'Максимум 100 символов').optional(),
  hire_date: z.union([z.string(), z.date()]).optional(),
  termination_date: z.union([z.string(), z.date()]).optional(),
  is_active: z.boolean().optional(),
});

type EmployeeFormData = z.infer<typeof employeeSchema>;

const EmployeeForm: React.FC<EmployeeFormProps> = ({ onSubmit, defaultValue, loading = false }) => {
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
    watch,
    setValue,
  } = useForm<EmployeeFormData>({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      ...defaultValue,
      is_active: defaultValue?.is_active ?? true,
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium mb-1">Имя</label>
          <Controller
            name="first_name"
            control={control}
            render={({ field }) => (
              <input {...field} className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
            )}
          />
          {errors.first_name && (
            <p className="text-red-500 text-xs">{errors.first_name.message}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Фамилия</label>
          <Controller
            name="last_name"
            control={control}
            render={({ field }) => (
              <input {...field} className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
            )}
          />
          {errors.last_name && (
            <p className="text-red-500 text-xs">{errors.last_name.message}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Отчество</label>
          <Controller
            name="middle_name"
            control={control}
            render={({ field }) => (
              <input {...field} className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
            )}
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Должность</label>
          <Controller
            name="position"
            control={control}
            render={({ field }) => (
              <input {...field} className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
            )}
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Email</label>
          <Controller
            name="email"
            control={control}
            render={({ field }) => (
              <input {...field} type="email" className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
            )}
          />
          {errors.email && <p className="text-red-500 text-xs">{errors.email.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Телефон</label>
          <Controller
            name="phone"
            control={control}
            render={({ field }) => (
              <input {...field} type="tel" className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
            )}
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Табельный номер</label>
          <Controller
            name="employee_number"
            control={control}
            render={({ field }) => (
              <input {...field} className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
            )}
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">ID для MAX</label>
          <Controller
            name="max_user_id"
            control={control}
            render={({ field }) => (
              <input {...field} placeholder="ID пользователя в MAX chat" className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
            )}
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Дата приема</label>
          <Controller
            name="hire_date"
            control={control}
            render={({ field }) => (
              <input 
                {...field} 
                type="date" 
                value={field.value instanceof Date ? field.value.toISOString().split('T')[0] : (field.value || '')}
                onChange={(e) => field.onChange(e.target.value ? new Date(e.target.value) : null)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" 
              />
            )}
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Дата увольнения</label>
          <Controller
            name="termination_date"
            control={control}
            render={({ field }) => (
              <input 
                {...field} 
                type="date" 
                value={field.value instanceof Date ? field.value.toISOString().split('T')[0] : (field.value || '')}
                onChange={(e) => field.onChange(e.target.value ? new Date(e.target.value) : null)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" 
              />
            )}
          />
        </div>
      </div>

      <div className="flex items-center space-x-4">
        <label className="flex items-center">
          <input
            type="checkbox"
            checked={!!watch('is_active')}
            onChange={(e) => setValue('is_active', e.target.checked)}
            className="mr-2"
          />
          Активен
        </label>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="px-4 py-2 bg-brand-500 text-white rounded-card-sm hover:bg-brand-600 disabled:opacity-50"
      >
        {loading ? 'Сохранение...' : 'Сохранить'}
      </button>
    </form>
  );
};

export default EmployeeForm;

using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Controls;

namespace RfidScanner.Views;

/// <summary>
/// Interaction logic for ChangeAssetDialog.xaml
/// </summary>
public partial class ChangeAssetDialog : Window
{
    private readonly string _assetName;
    private readonly string _inventoryNumber;
    private readonly string _currentLocation;
    private readonly string _currentResponsible;
    private readonly List<Dictionary<string, object>> _rooms;
    private readonly List<Dictionary<string, object>> _employees;

    public string? SelectedRoom { get; private set; }
    public string? SelectedResponsible { get; private set; }
    public bool IsConfirmed { get; private set; }

    public ChangeAssetDialog(string assetName, string inventoryNumber, string currentLocation, 
        string currentResponsible, List<Dictionary<string, object>> rooms, List<Dictionary<string, object>> employees)
    {
        InitializeComponent();
        
        _assetName = assetName;
        _inventoryNumber = inventoryNumber;
        _currentLocation = currentLocation;
        _currentResponsible = currentResponsible;
        _rooms = rooms;
        _employees = employees;

        // Заполняем информацию об активе
        AssetNameText.Text = assetName;
        AssetInventoryText.Text = $"Инв: {inventoryNumber}";
        AssetLocationText.Text = $"📍 Помещение: {currentLocation}";
        AssetResponsibleText.Text = $"👤 Ответственный: {currentResponsible}";

        // Заполняем список помещений
        foreach (var room in rooms)
        {
            if (room.TryGetValue("name", out var name) && name != null)
            {
                var item = new ComboBoxItem { Content = name.ToString() };
                item.Tag = room;
                RoomComboBox.Items.Add(item);
            }
        }

        // Заполняем список сотрудников
        foreach (var emp in employees)
        {
            if (emp.TryGetValue("full_name", out var fullName) && fullName != null)
            {
                var item = new ComboBoxItem { Content = fullName.ToString() };
                item.Tag = emp;
                ResponsibleComboBox.Items.Add(item);
            }
        }

        // Подписываемся на изменения для обновления предупреждения
        RoomComboBox.SelectionChanged += (s, e) => UpdateWarning();
        ResponsibleComboBox.SelectionChanged += (s, e) => UpdateWarning();
    }

    private void UpdateWarning()
    {
        var changes = new List<string>();
        
        if (RoomComboBox.SelectedItem is ComboBoxItem roomItem && roomItem.Content?.ToString() != "— Без изменений —")
        {
            var content = roomItem.Content?.ToString() ?? "";
            if (!string.IsNullOrEmpty(content))
            {
                changes.Add($"Помещение → {content}");
            }
        }
        
        if (ResponsibleComboBox.SelectedItem is ComboBoxItem empItem && empItem.Content?.ToString() != "— Без изменений —")
        {
            var content = empItem.Content?.ToString() ?? "";
            if (!string.IsNullOrEmpty(content))
            {
                changes.Add($"Ответственный → {content}");
            }
        }

        if (changes.Count > 0)
        {
            ChangesListText.Text = string.Join("\n", changes);
            WarningBorder.Visibility = Visibility.Visible;
        }
        else
        {
            WarningBorder.Visibility = Visibility.Collapsed;
        }
    }

    private void ConfirmButton_Click(object sender, RoutedEventArgs e)
    {
        if (RoomComboBox.SelectedItem is ComboBoxItem roomItem && roomItem.Content?.ToString() != "— Без изменений —")
        {
            SelectedRoom = roomItem.Content?.ToString();
        }

        if (ResponsibleComboBox.SelectedItem is ComboBoxItem empItem && empItem.Content?.ToString() != "— Без изменений —")
        {
            SelectedResponsible = empItem.Content?.ToString();
        }

        IsConfirmed = true;
        DialogResult = true;
        Close();
    }

    private void CancelButton_Click(object sender, RoutedEventArgs e)
    {
        DialogResult = false;
        Close();
    }
}

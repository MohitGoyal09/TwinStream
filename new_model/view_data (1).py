"""
Simple script to view and explore the downloaded IMD rainfall dataset
"""

import pandas as pd
import os

def view_dataset():
    """Load and display the IMD rainfall dataset"""
    
    # Check which data files exist
    data_files = {
        'imd': 'data/varanasi_rainfall_imd.csv',
        'sample': 'data/varanasi_rainfall_sample.csv'
    }
    
    available_files = {}
    for name, path in data_files.items():
        if os.path.exists(path):
            available_files[name] = path
    
    if not available_files:
        print("❌ No data files found!")
        print("\nPlease run: python rainfall_analysis.py")
        print("to download or generate the data first.")
        return
    
    # Load the most recent data file (prefer IMD over sample)
    if 'imd' in available_files:
        filepath = available_files['imd']
        data_type = "IMD Real Data"
    else:
        filepath = available_files['sample']
        data_type = "Sample Data"
    
    print(f"📊 Loading {data_type} from: {filepath}")
    print("=" * 70)
    
    # Load data
    df = pd.read_csv(filepath)
    df['Date'] = pd.to_datetime(df['Date'])
    
    # Display basic information
    print(f"\n📅 Date Range: {df['Date'].min().date()} to {df['Date'].max().date()}")
    print(f"📈 Total Records: {len(df):,}")
    print(f"🗓️  Years Covered: {df['Date'].dt.year.nunique()} years")
    
    # Statistical summary
    print("\n" + "=" * 70)
    print("📊 STATISTICAL SUMMARY")
    print("=" * 70)
    print(f"Mean Rainfall:      {df['Rainfall'].mean():.2f} mm")
    print(f"Median Rainfall:    {df['Rainfall'].median():.2f} mm")
    print(f"Std Deviation:      {df['Rainfall'].std():.2f} mm")
    print(f"Min Rainfall:       {df['Rainfall'].min():.2f} mm")
    print(f"Max Rainfall:       {df['Rainfall'].max():.2f} mm")
    print(f"Total Rainfall:     {df['Rainfall'].sum():,.2f} mm")
    
    # Year-wise summary
    print("\n" + "=" * 70)
    print("📅 ANNUAL RAINFALL SUMMARY (Last 10 Years)")
    print("=" * 70)
    
    df['Year'] = df['Date'].dt.year
    yearly = df.groupby('Year')['Rainfall'].agg(['sum', 'mean', 'max']).round(2)
    yearly.columns = ['Total (mm)', 'Average (mm)', 'Max (mm)']
    
    # Show last 10 years
    print(yearly.tail(10).to_string())
    
    # Monthly pattern (average across all years)
    print("\n" + "=" * 70)
    print("📆 MONTHLY RAINFALL PATTERN (Average across all years)")
    print("=" * 70)
    
    df['Month'] = df['Date'].dt.month
    monthly = df.groupby('Month')['Rainfall'].mean().round(2)
    months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 
              'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    
    for i, month in enumerate(months, 1):
        bar_length = int(monthly[i] / 10)  # Scale for visualization
        bar = '█' * bar_length
        print(f"{month}: {monthly[i]:>7.2f} mm {bar}")
    
    # Show first few rows
    print("\n" + "=" * 70)
    print("📋 FIRST 10 ROWS OF DATA")
    print("=" * 70)
    print(df[['Date', 'Rainfall']].head(10).to_string(index=False))
    
    print("\n" + "=" * 70)
    print("✅ Dataset loaded successfully!")
    print(f"💾 Full data available at: {filepath}")
    print("=" * 70)
    
    return df


if __name__ == "__main__":
    view_dataset()

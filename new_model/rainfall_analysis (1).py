"""
Varanasi Rainfall Analysis and Modeling
Historical rainfall data analysis for the last 100 years
"""

import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
from datetime import datetime
import os

try:
    import imdlib as imd
    IMDLIB_AVAILABLE = True
except ImportError:
    IMDLIB_AVAILABLE = False
    print("Warning: imdlib not installed. Install with: pip install imdlib")

# Set style for visualizations
sns.set_style("whitegrid")
plt.rcParams['figure.figsize'] = (12, 6)

class RainfallAnalyzer:
    """Main class for analyzing rainfall data"""
    
    def __init__(self, data_path=None):
        """Initialize the analyzer with data path"""
        self.data_path = data_path
        self.data = None
        self.create_directories()
    
    def create_directories(self):
        """Create necessary directories if they don't exist"""
        dirs = ['data', 'models', 'visualizations']
        for dir_name in dirs:
            os.makedirs(dir_name, exist_ok=True)
    
    def download_imd_data(self, start_year=1926, end_year=2025):
        """
        Download IMD rainfall data for Varanasi
        Varanasi coordinates: Latitude: 25.3176° N, Longitude: 82.9739° E
        
        Args:
            start_year: Starting year for data download
            end_year: Ending year for data download
        
        Returns:
            DataFrame with rainfall data
        """
        if not IMDLIB_AVAILABLE:
            print("Error: imdlib is not installed. Please run: pip install imdlib")
            return None
        
        print(f"Downloading IMD rainfall data for Varanasi ({start_year}-{end_year})...")
        print("Varanasi coordinates: Lat 25.3176°N, Lon 82.9739°E")
        
        # Varanasi coordinates
        varanasi_lat = 25.3176
        varanasi_lon = 82.9739
        
        all_data = []
        
        # IMD data is available from 1901 onwards
        # Download year by year to avoid memory issues
        for year in range(start_year, end_year + 1):
            try:
                print(f"Downloading data for year {year}...", end=" ")
                
                # Download rainfall data for the year
                data = imd.get_data(variable='rain', 
                                   fn='yearwise', 
                                   year=year, 
                                   file_format='netcdf')
                
                # Extract data for Varanasi location
                # imdlib returns gridded data, we need to extract for specific coordinates
                rainfall_series = data.sel(lat=varanasi_lat, 
                                          lon=varanasi_lon, 
                                          method='nearest')
                
                # Convert to DataFrame
                df_year = rainfall_series.to_dataframe().reset_index()
                df_year = df_year[['time', 'rain']]
                df_year.columns = ['Date', 'Rainfall']
                
                all_data.append(df_year)
                print("✓")
                
            except Exception as e:
                print(f"✗ Error: {str(e)}")
                continue
        
        if not all_data:
            print("No data downloaded successfully!")
            return None
        
        # Combine all years
        self.data = pd.concat(all_data, ignore_index=True)
        self.data['Date'] = pd.to_datetime(self.data['Date'])
        
        # Save to CSV
        output_file = 'data/varanasi_rainfall_imd.csv'
        self.data.to_csv(output_file, index=False)
        print(f"\nData saved to: {output_file}")
        print(f"Total records: {len(self.data)}")
        
        return self.data
    
    def load_data(self, filepath):
        """
        Load rainfall data from CSV file
        Expected columns: Date, Rainfall (mm)
        """
        try:
            self.data = pd.read_csv(filepath)
            print(f"Data loaded successfully: {len(self.data)} records")
            print(f"Date range: {self.data['Date'].min()} to {self.data['Date'].max()}")
            return True
        except FileNotFoundError:
            print(f"Error: File not found at {filepath}")
            return False
        except Exception as e:
            print(f"Error loading data: {str(e)}")
            return False
    
    def generate_sample_data(self, start_year=1926, end_year=2026):
        """
        Generate sample rainfall data for demonstration
        This simulates monthly rainfall with seasonal patterns
        """
        dates = pd.date_range(start=f'{start_year}-01-01', 
                            end=f'{end_year}-12-31', 
                            freq='M')
        
        # Simulate rainfall with seasonal pattern (monsoon in Jun-Sep)
        np.random.seed(42)
        rainfall = []
        
        for date in dates:
            month = date.month
            # Monsoon months (Jun-Sep) have higher rainfall
            if month in [6, 7, 8, 9]:
                base_rain = np.random.normal(200, 80)
            # Winter months have less rainfall
            elif month in [11, 12, 1, 2]:
                base_rain = np.random.normal(10, 5)
            # Transition months
            else:
                base_rain = np.random.normal(30, 15)
            
            # Add trend (slight increase over years to simulate climate change)
            year_factor = (date.year - start_year) * 0.2
            rainfall.append(max(0, base_rain + year_factor))
        
        self.data = pd.DataFrame({
            'Date': dates,
            'Rainfall': rainfall
        })
        
        print(f"Sample data generated: {len(self.data)} records")
        print(f"Date range: {start_year} to {end_year}")
        
        # Save sample data
        self.data.to_csv('data/varanasi_rainfall_sample.csv', index=False)
        return self.data
    
    def basic_statistics(self):
        """Calculate and display basic statistics"""
        if self.data is None:
            print("No data loaded!")
            return
        
        print("\n=== Basic Rainfall Statistics ===")
        print(f"Mean annual rainfall: {self.data['Rainfall'].mean():.2f} mm")
        print(f"Median rainfall: {self.data['Rainfall'].median():.2f} mm")
        print(f"Standard deviation: {self.data['Rainfall'].std():.2f} mm")
        print(f"Maximum rainfall: {self.data['Rainfall'].max():.2f} mm")
        print(f"Minimum rainfall: {self.data['Rainfall'].min():.2f} mm")
    
    def plot_time_series(self):
        """Plot rainfall time series"""
        if self.data is None:
            print("No data loaded!")
            return
        
        plt.figure(figsize=(14, 6))
        plt.plot(pd.to_datetime(self.data['Date']), 
                self.data['Rainfall'], 
                linewidth=0.5, 
                alpha=0.7)
        plt.title('Varanasi Rainfall Pattern (Last 100 Years)', fontsize=16, fontweight='bold')
        plt.xlabel('Year', fontsize=12)
        plt.ylabel('Rainfall (mm)', fontsize=12)
        plt.grid(True, alpha=0.3)
        plt.tight_layout()
        plt.savefig('visualizations/rainfall_timeseries.png', dpi=300, bbox_inches='tight')
        print("Time series plot saved to: visualizations/rainfall_timeseries.png")
        plt.close()
    
    def plot_trend_analysis(self):
        """Plot trend analysis with moving average"""
        if self.data is None:
            print("No data loaded!")
            return
        
        # Calculate rolling average
        self.data['MA_12'] = self.data['Rainfall'].rolling(window=12).mean()
        
        plt.figure(figsize=(14, 6))
        plt.plot(pd.to_datetime(self.data['Date']), 
                self.data['Rainfall'], 
                linewidth=0.5, 
                alpha=0.4, 
                label='Monthly Rainfall')
        plt.plot(pd.to_datetime(self.data['Date']), 
                self.data['MA_12'], 
                linewidth=2, 
                color='red', 
                label='12-Month Moving Average')
        plt.title('Rainfall Trend Analysis - Varanasi', fontsize=16, fontweight='bold')
        plt.xlabel('Year', fontsize=12)
        plt.ylabel('Rainfall (mm)', fontsize=12)
        plt.legend()
        plt.grid(True, alpha=0.3)
        plt.tight_layout()
        plt.savefig('visualizations/rainfall_trend.png', dpi=300, bbox_inches='tight')
        print("Trend analysis plot saved to: visualizations/rainfall_trend.png")
        plt.close()


def main():
    """Main execution function"""
    print("=" * 60)
    print("Varanasi Rainfall Analysis - Last 100 Years")
    print("=" * 60)
    
    # Initialize analyzer
    analyzer = RainfallAnalyzer()
    
    # Ask user which data source to use
    print("\nData Source Options:")
    print("1. Download real IMD data (requires imdlib)")
    print("2. Use sample/simulated data")
    
    choice = input("\nEnter your choice (1 or 2): ").strip()
    
    if choice == "1":
        if not IMDLIB_AVAILABLE:
            print("\nError: imdlib not installed!")
            print("Install with: pip install imdlib")
            print("Falling back to sample data...\n")
            analyzer.generate_sample_data(start_year=1926, end_year=2025)
        else:
            # Download IMD data
            # Note: IMD gridded data is available from 1901
            analyzer.download_imd_data(start_year=1926, end_year=2025)
    else:
        # Generate sample data
        print("\nGenerating sample rainfall data...")
        analyzer.generate_sample_data(start_year=1926, end_year=2025)
    
    if analyzer.data is not None:
        # Perform basic analysis
        analyzer.basic_statistics()
        
        # Generate visualizations
        print("\nGenerating visualizations...")
        analyzer.plot_time_series()
        analyzer.plot_trend_analysis()
        
        print("\n" + "=" * 60)
        print("Analysis complete! Check the 'visualizations' folder for plots.")
        print("=" * 60)
    else:
        print("\nError: No data available for analysis!")


if __name__ == "__main__":
    main()

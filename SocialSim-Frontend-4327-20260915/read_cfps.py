import pandas as pd

# 替换成你的 .dta 文件实际路径
file_path = r"D:\Xinchun's File\FDU\项目\青年心态模拟\cfps2010adult_202008.dta"

with pd.read_stata(
    file_path,
    iterator=True,
    convert_categoricals=False
) as reader:

    print("总样本量：", reader.nobs)
    print("变量数量：", len(reader.varlist))

    print("\n前5行数据：")
    print(reader.read(5).iloc[:, :10])

    print("\n与研究相关的变量：")
    keywords = ["工作", "就业", "收入", "未来", "信心", "努力", "社会关系", "上网"]

    for name, label in reader.variable_labels().items():
        if any(word in str(label) for word in keywords):
            print(f"{name}: {label}")